import {
    type Agent,
    type AgentActivityEvent,
    type ConfigureAgentInput,
    reasoningChangeResetsSession,
} from '@haus/api';
import { and, eq, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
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

export interface ConfigureAgentResult {
    agent: Agent;
    rotation: AgentConfigurationRotation | null;
}

/**
 * Changes an Agent's desired runtime/model on its existing Computer. The
 * Computer assignment is immutable and absent from the input, and the new pair
 * is validated only against that same Computer's last-reported inventory — so
 * an offline Computer's saved config still fails closed on a cross-Computer or
 * unreported reference.
 */
export async function configureAgent(
    db: HausDatabase,
    member: HausUser | null,
    input: ConfigureAgentInput,
    catalog: AgentModelCatalog = computerModelCatalog
): Promise<ConfigureAgentResult> {
    return await db.transaction(async (tx) => {
        await lockServerRow(tx, input.serverId);
        const server = await requireServerMembership(tx, member, input.serverId);

        if (!member) {
            throw new AgentConfigDeniedError('Sign in to configure an Agent.');
        }

        if (server.role !== 'owner' && server.role !== 'admin') {
            throw new AgentConfigDeniedError(
                'Only a Server Owner or Admin can configure an Agent.'
            );
        }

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
        const changed =
            agent.desiredRuntimeId !== input.runtimeId ||
            agent.desiredModelId !== input.modelId ||
            agent.desiredReasoningEffort !== desiredReasoningEffort;
        const delivery = await deliveryStore.readDeliveryState(tx, input.agentId);
        const hasActiveRun = Boolean(delivery?.activeRunId);
        const deferred =
            hasActiveRun &&
            (delivery?.activeRunModelId !== input.modelId ||
                delivery.activeRunRuntimeId !== input.runtimeId ||
                delivery.activeRunReasoningEffort !== desiredReasoningEffort);
        const rotateNow =
            !hasActiveRun &&
            (agent.desiredRuntimeId !== input.runtimeId ||
                agent.desiredModelId !== input.modelId ||
                (reasoningChangeResetsSession(input.runtimeId) &&
                    agent.desiredReasoningEffort !== desiredReasoningEffort));

        const [configured] = await tx
            .update(agentsTable)
            .set({
                desiredModelId: input.modelId,
                ...(input.reasoningEffort ? { desiredReasoningEffort: input.reasoningEffort } : {}),
                desiredRuntimeId: input.runtimeId,
                ...(rotateNow
                    ? {
                          sessionGeneration: sql`${agentsTable.sessionGeneration} + 1`,
                          sessionResetKind: 'session' as const,
                      }
                    : {}),
            })
            .where(and(eq(agentsTable.serverId, input.serverId), eq(agentsTable.id, input.agentId)))
            .returning({ sessionGeneration: agentsTable.sessionGeneration });
        if (!configured) {
            throw new AgentConfigDeniedError('No configured Agent exists with that id.');
        }

        await liftWakePauseOnExecutionChange(tx, agent, input);

        let rotation: AgentConfigurationRotation | null = null;
        if (changed || deferred) {
            if (rotateNow) {
                await tx
                    .delete(agentMessageDraftsTable)
                    .where(eq(agentMessageDraftsTable.agentId, input.agentId));
                await recordSessionRotation(tx, {
                    agentId: input.agentId,
                    generation: configured.sessionGeneration,
                    reason: 'configuration',
                    serverId: input.serverId,
                });
            }
            rotation = {
                activity: null,
                chatId: delivery?.activeRunChatId ?? null,
                computerId: agent.computerId,
                deferred,
                runId: rotateNow ? (delivery?.activeRunId ?? null) : null,
                sessionGeneration: configured.sessionGeneration,
            };
        }

        const captainChat = alias(chatsTable, 'captain_chat');
        const [row] = await tx
            .select({
                activeRunId: agentDeliveryTable.activeRunId,
                avatarColor: agentsTable.avatarColor,
                avatarId: agentsTable.avatarId,
                color: agentsTable.color,
                computerId: agentsTable.computerId,
                connectionAdmin: agentsTable.connectionAdmin,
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

        return {
            agent: toAgent({
                ...row,
                activeRunId: row.activeRunId ?? null,
                computerHealth,
                createdByUserId: row.createdByUserId ?? null,
                consecutiveFailures: row.consecutiveFailures ?? 0,
                stopped: row.stopped ?? false,
            } satisfies ConfiguredAgentRow),
            rotation,
        };
    });
}

/** A new runtime or model is a human fix attempt: it lifts any wake pause. */
async function liftWakePauseOnExecutionChange(
    tx: HausDatabase,
    current: { desiredModelId: string | null; desiredRuntimeId: string | null },
    input: ConfigureAgentInput
): Promise<void> {
    if (current.desiredRuntimeId !== input.runtimeId || current.desiredModelId !== input.modelId) {
        await clearDeliveryFailures(tx, input.agentId);
    }
}
