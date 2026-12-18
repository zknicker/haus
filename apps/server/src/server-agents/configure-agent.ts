import {
    type Agent,
    type AgentActivityEvent,
    type AgentReasoningEffort,
    type ConfigureAgentInput,
    reasoningChangeResetsSession,
} from '@haus/api';
import { and, eq, sql } from 'drizzle-orm';
import { alias, type PgUpdateSetSource } from 'drizzle-orm/pg-core';
import { clearDeliveryFailures, wakePauseColumns } from '../agent-delivery/failure-hold.ts';
import { recordSessionRotation } from '../agent-delivery/session-rotation.ts';
import * as deliveryStore from '../agent-delivery/store.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    agentDeliveryTable,
    agentMessageDraftsTable,
    agentsTable,
    chatsTable,
} from '../postgres/schema.ts';
import { requireServerMembership } from '../servers/server-access.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import type { HausUser } from '../users/haus-user.ts';
import { AgentConfigDeniedError } from './agent-config-errors.ts';
import { resolveAssignedComputer } from './agent-inventory.ts';
import {
    type AgentModelCatalog,
    assertModelAvailable,
    computerModelCatalog,
} from './agent-model-catalog.ts';
import { type ConfiguredAgentRow, toAgent } from './agent-shape.ts';

export interface AgentConfigurationRotation {
    activity: AgentActivityEvent | null;
    chatId: string | null;
    computerId: string;
    deferred: boolean;
    runId: string | null;
    sessionGeneration: number;
}

interface ConfigureAgentResult {
    agent: Agent;
    rotation: AgentConfigurationRotation | null;
}

interface AgentExecution {
    desiredModelId: string | null;
    desiredReasoningEffort: AgentReasoningEffort;
    desiredRuntimeId: string | null;
}

interface ExecutionChange {
    changed: boolean;
    deferred: boolean;
    rotateNow: boolean;
}

export async function configureAgent(
    db: HausDatabase,
    member: HausUser | null,
    input: ConfigureAgentInput,
    catalog: AgentModelCatalog = computerModelCatalog
) {
    const result: ConfigureAgentResult = await db.transaction(async (tx) => {
        await lockServerRow(tx, input.serverId);
        await requireConfigureAuthority(tx, member, input.serverId);
        const agent = await readAgentExecution(tx, input);

        const { health: computerHealth, inventory } = await resolveAssignedComputer(tx, {
            computerId: agent.computerId,
            serverId: input.serverId,
        });
        const desiredReasoningEffort = input.reasoningEffort ?? agent.desiredReasoningEffort;
        await assertModelAvailable(tx, catalog, inventory, {
            modelId: input.modelId,
            reasoningEffort: desiredReasoningEffort,
            runtimeId: input.runtimeId,
            serverId: input.serverId,
        });
        const delivery = await deliveryStore.readDeliveryState(tx, input.agentId);
        const change = planExecutionChange(agent, delivery, input, desiredReasoningEffort);

        const [configured] = await tx
            .update(agentsTable)
            .set(executionUpdate(input, change.rotateNow))
            .where(and(eq(agentsTable.serverId, input.serverId), eq(agentsTable.id, input.agentId)))
            .returning({ sessionGeneration: agentsTable.sessionGeneration });
        if (!configured) {
            throw new AgentConfigDeniedError('No configured Agent exists with that id.');
        }

        await liftWakePauseOnExecutionChange(tx, agent, input);

        const rotation =
            change.changed || change.deferred
                ? await recordConfigurationRotation(tx, input, {
                      change,
                      computerId: agent.computerId,
                      delivery,
                      sessionGeneration: configured.sessionGeneration,
                  })
                : null;

        return { agent: await readConfiguredAgent(tx, input, computerHealth), rotation };
    });
    return result;
}

async function requireConfigureAuthority(
    tx: HausDatabase,
    member: HausUser | null,
    serverId: string
) {
    const server = await requireServerMembership(tx, member, serverId);
    if (!member) {
        throw new AgentConfigDeniedError('Sign in to configure an Agent.');
    }
    if (server.role !== 'owner' && server.role !== 'admin') {
        throw new AgentConfigDeniedError('Only a Server Owner or Admin can configure an Agent.');
    }
}

async function readAgentExecution(tx: HausDatabase, input: ConfigureAgentInput) {
    const [agent] = await tx
        .select({
            computerId: agentsTable.computerId,
            createdByAgentId: agentsTable.createdByAgentId,
            createdByUserId: agentsTable.createdByUserId,
            desiredModelId: agentsTable.desiredModelId,
            desiredReasoningEffort: agentsTable.desiredReasoningEffort,
            desiredRuntimeId: agentsTable.desiredRuntimeId,
        })
        .from(agentsTable)
        .where(and(eq(agentsTable.serverId, input.serverId), eq(agentsTable.id, input.agentId)))
        .limit(1);
    if (!agent?.computerId) {
        throw new AgentConfigDeniedError('No configured Agent exists with that id.');
    }
    return { ...agent, computerId: agent.computerId };
}

function planExecutionChange(
    agent: AgentExecution,
    delivery: deliveryStore.AgentDeliveryRow | null,
    input: ConfigureAgentInput,
    desiredReasoningEffort: AgentReasoningEffort
) {
    const runtimeOrModelChanged =
        agent.desiredRuntimeId !== input.runtimeId || agent.desiredModelId !== input.modelId;
    const reasoningChanged = agent.desiredReasoningEffort !== desiredReasoningEffort;
    const hasActiveRun = Boolean(delivery?.activeRunId);
    const change: ExecutionChange = {
        changed: runtimeOrModelChanged || reasoningChanged,
        deferred:
            hasActiveRun &&
            (delivery?.activeRunModelId !== input.modelId ||
                delivery.activeRunRuntimeId !== input.runtimeId ||
                delivery.activeRunReasoningEffort !== desiredReasoningEffort),
        rotateNow:
            !hasActiveRun &&
            (runtimeOrModelChanged ||
                (reasoningChangeResetsSession(input.runtimeId) && reasoningChanged)),
    };
    return change;
}

function executionUpdate(input: ConfigureAgentInput, rotateNow: boolean) {
    const set: PgUpdateSetSource<typeof agentsTable> = {
        desiredModelId: input.modelId,
        desiredRuntimeId: input.runtimeId,
    };
    if (input.reasoningEffort) {
        set.desiredReasoningEffort = input.reasoningEffort;
    }
    if (rotateNow) {
        set.sessionGeneration = sql`${agentsTable.sessionGeneration} + 1`;
        set.sessionResetKind = 'session';
    }
    return set;
}

async function recordConfigurationRotation(
    tx: HausDatabase,
    input: ConfigureAgentInput,
    rotation: {
        change: ExecutionChange;
        computerId: string;
        delivery: deliveryStore.AgentDeliveryRow | null;
        sessionGeneration: number;
    }
) {
    const { change, delivery } = rotation;
    if (change.rotateNow) {
        await tx
            .delete(agentMessageDraftsTable)
            .where(eq(agentMessageDraftsTable.agentId, input.agentId));
        await recordSessionRotation(tx, {
            agentId: input.agentId,
            generation: rotation.sessionGeneration,
            reason: 'configuration',
            serverId: input.serverId,
        });
    }
    const recorded: AgentConfigurationRotation = {
        activity: null,
        chatId: delivery?.activeRunChatId ?? null,
        computerId: rotation.computerId,
        deferred: change.deferred,
        runId: change.rotateNow ? (delivery?.activeRunId ?? null) : null,
        sessionGeneration: rotation.sessionGeneration,
    };
    return recorded;
}

async function readConfiguredAgent(
    tx: HausDatabase,
    input: ConfigureAgentInput,
    computerHealth: ConfiguredAgentRow['computerHealth']
) {
    const captainChat = alias(chatsTable, 'captain_chat');
    const [row] = await tx
        .select({
            activeRunId: agentDeliveryTable.activeRunId,
            avatarColor: agentsTable.avatarColor,
            avatarId: agentsTable.avatarId,
            color: agentsTable.color,
            computerId: agentsTable.computerId,
            connectionAdmin: agentsTable.connectionAdmin,
            proactiveWork: agentsTable.proactiveWork,
            modelConnectionId: agentsTable.modelConnectionId,
            createdByAgentId: agentsTable.createdByAgentId,
            createdByUserId: agentsTable.createdByUserId,
            createdAt: agentsTable.createdAt,
            description: agentsTable.description,
            desiredModelId: agentsTable.desiredModelId,
            desiredReasoningEffort: agentsTable.desiredReasoningEffort,
            desiredRuntimeId: agentsTable.desiredRuntimeId,
            displayName: agentsTable.displayName,
            captainChatId: captainChat.id,
            crewComputerId: agentsTable.crewComputerId,
            crewModel: agentsTable.crewModel,
            ownerUserId: agentsTable.ownerUserId,
            effectiveBackgroundSubagents: agentsTable.effectiveBackgroundSubagents,
            effectiveHausAgentAppliedAt: agentsTable.effectiveHausAgentAppliedAt,
            effectiveHausAgentStatus: agentsTable.effectiveHausAgentStatus,
            effectiveHausAgentVersion: agentsTable.effectiveHausAgentVersion,
            effectiveMissing: agentsTable.effectiveMissing,
            effectiveModelId: agentsTable.effectiveModelId,
            effectiveReasoningEffort: agentsTable.effectiveReasoningEffort,
            effectiveReportedAt: agentsTable.effectiveReportedAt,
            effectiveRuntimeId: agentsTable.effectiveRuntimeId,
            handle: agentsTable.handle,
            id: agentsTable.id,
            serverId: agentsTable.serverId,
            stopped: agentDeliveryTable.stopped,
            ...wakePauseColumns,
        })
        .from(agentsTable)
        .leftJoin(
            captainChat,
            and(
                eq(captainChat.serverId, agentsTable.serverId),
                eq(captainChat.captainAgentId, agentsTable.id),
                eq(captainChat.kind, 'captain')
            )
        )
        .leftJoin(agentDeliveryTable, eq(agentDeliveryTable.agentId, agentsTable.id))
        .where(and(eq(agentsTable.serverId, input.serverId), eq(agentsTable.id, input.agentId)))
        .limit(1);

    if (!row) {
        throw new AgentConfigDeniedError('No configured Agent exists with that id.');
    }

    return toAgent({
        ...row,
        activeRunId: row.activeRunId ?? null,
        computerHealth,
        createdByUserId: row.createdByUserId ?? null,
        consecutiveFailures: row.consecutiveFailures ?? 0,
        stopped: row.stopped ?? false,
    } satisfies ConfiguredAgentRow);
}

async function liftWakePauseOnExecutionChange(
    tx: HausDatabase,
    current: { desiredModelId: string | null; desiredRuntimeId: string | null },
    input: ConfigureAgentInput
) {
    if (current.desiredRuntimeId !== input.runtimeId || current.desiredModelId !== input.modelId) {
        await clearDeliveryFailures(tx, input.agentId);
    }
}
