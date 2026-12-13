import type { AgentReasoningEffort } from '@haus/api';
import { and, eq, isNotNull, isNull, lte, or } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentDeliveryTable, agentInboxTable, agentsTable } from '../postgres/schema.ts';
import { markConcreteItemsServed, markInboxItemsAccepted } from './inbox-store.ts';
import type { WakeState } from './wake-pause.ts';

export * from './inbox-reads.ts';
export * from './inbox-store.ts';

export interface AgentDeliveryRow extends WakeState {
    acceptedAt: Date | null;
    activeRunChatId: string | null;
    activeRunComputerId: string | null;
    activeRunId: string | null;
    activeRunModelId: string | null;
    activeRunReasoningEffort: AgentReasoningEffort | null;
    activeRunRuntimeId: string | null;
    agentChainTurns: number;
    agentId: string;
    serverId: string;
    stopped: boolean;
}

export async function readAgentServerId(db: HausDatabase, agentId: string) {
    const [row] = await db
        .select({ serverId: agentsTable.serverId })
        .from(agentsTable)
        .where(eq(agentsTable.id, agentId))
        .limit(1);
    return row?.serverId ?? null;
}

export async function readDeliveryState(db: HausDatabase, agentId: string) {
    const [row] = await db
        .select()
        .from(agentDeliveryTable)
        .where(eq(agentDeliveryTable.agentId, agentId))
        .limit(1);
    return row ?? null;
}

export async function ensureDeliveryState(
    db: HausDatabase,
    input: { agentId: string; serverId: string }
) {
    await db
        .insert(agentDeliveryTable)
        .values({ agentId: input.agentId, serverId: input.serverId })
        .onConflictDoNothing({ target: agentDeliveryTable.agentId });
}

export async function setStopped(
    db: HausDatabase,
    input: { agentId: string; serverId: string; stopped: boolean }
) {
    await ensureDeliveryState(db, input);
    await db
        .update(agentDeliveryTable)
        .set({ stopped: input.stopped, updatedAt: new Date() })
        .where(eq(agentDeliveryTable.agentId, input.agentId));
}

export async function beginActiveRun(
    db: HausDatabase,
    input: {
        agentId: string;
        chatId: string | null;
        computerId: string;
        modelId: string;
        reasoningEffort: AgentReasoningEffort;
        runId: string;
        runtimeId: string;
    }
) {
    await db
        .update(agentDeliveryTable)
        .set({
            acceptedAt: null,
            activeRunChatId: input.chatId,
            activeRunComputerId: input.computerId,
            activeRunId: input.runId,
            activeRunModelId: input.modelId,
            activeRunReasoningEffort: input.reasoningEffort,
            activeRunRuntimeId: input.runtimeId,
            dispatchedAt: new Date(),
            updatedAt: new Date(),
        })
        .where(eq(agentDeliveryTable.agentId, input.agentId));
}

export async function markAccepted(db: HausDatabase, input: { agentId: string; runId: string }) {
    await db
        .update(agentDeliveryTable)
        .set({ acceptedAt: new Date(), updatedAt: new Date() })
        .where(
            and(
                eq(agentDeliveryTable.agentId, input.agentId),
                eq(agentDeliveryTable.activeRunId, input.runId),
                isNull(agentDeliveryTable.acceptedAt)
            )
        );
    await markInboxItemsAccepted(db, input);
    await markConcreteItemsServed(db, input);
}

export async function markDispatched(db: HausDatabase, input: { agentId: string; runId: string }) {
    await db
        .update(agentDeliveryTable)
        .set({ dispatchedAt: new Date(), updatedAt: new Date() })
        .where(
            and(
                eq(agentDeliveryTable.agentId, input.agentId),
                eq(agentDeliveryTable.activeRunId, input.runId)
            )
        );
}

export async function clearActiveRun(db: HausDatabase, agentId: string) {
    await db
        .update(agentDeliveryTable)
        .set({
            acceptedAt: null,
            activeRunChatId: null,
            activeRunComputerId: null,
            activeRunId: null,
            activeRunModelId: null,
            activeRunReasoningEffort: null,
            activeRunRuntimeId: null,
            dispatchedAt: null,
            updatedAt: new Date(),
        })
        .where(eq(agentDeliveryTable.agentId, agentId));
}

export async function setAgentChainTurns(
    db: HausDatabase,
    input: { agentId: string; turns: number }
) {
    await db
        .update(agentDeliveryTable)
        .set({ agentChainTurns: input.turns, updatedAt: new Date() })
        .where(eq(agentDeliveryTable.agentId, input.agentId));
}

export async function listDispatchCandidates(db: HausDatabase) {
    const now = new Date();
    const unacknowledged = await db
        .select({ agentId: agentDeliveryTable.agentId, serverId: agentDeliveryTable.serverId })
        .from(agentDeliveryTable)
        .innerJoin(
            agentsTable,
            and(
                eq(agentsTable.serverId, agentDeliveryTable.serverId),
                eq(agentsTable.id, agentDeliveryTable.agentId)
            )
        )
        .where(
            and(
                isNotNull(agentDeliveryTable.activeRunId),
                isNull(agentDeliveryTable.acceptedAt),
                isNull(agentsTable.retiredAt)
            )
        );
    const queued = await db
        .selectDistinct({
            agentId: agentDeliveryTable.agentId,
            serverId: agentDeliveryTable.serverId,
        })
        .from(agentInboxTable)
        .innerJoin(agentDeliveryTable, eq(agentDeliveryTable.agentId, agentInboxTable.agentId))
        .innerJoin(
            agentsTable,
            and(
                eq(agentsTable.serverId, agentDeliveryTable.serverId),
                eq(agentsTable.id, agentDeliveryTable.agentId)
            )
        )
        .where(
            and(
                isNull(agentInboxTable.runId),
                eq(agentInboxTable.state, 'queued'),
                isNull(agentDeliveryTable.activeRunId),
                eq(agentDeliveryTable.stopped, false),
                isNull(agentsTable.retiredAt),
                or(isNull(agentDeliveryTable.retryAfter), lte(agentDeliveryTable.retryAfter, now))
            )
        );

    const byAgent = new Map<string, { agentId: string; serverId: string }>();
    for (const row of [...unacknowledged, ...queued]) {
        byAgent.set(row.agentId, row);
    }
    return [...byAgent.values()] satisfies { agentId: string; serverId: string }[];
}
