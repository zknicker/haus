import {
    type AgentTurnCutAttention,
    type AgentTurnSummary,
    agentTurnCutAttentionSchema,
} from '@haus/api';
import { and, eq } from 'drizzle-orm';
import { memoryTidySource } from '../memory-tidy/memory-tidy-queue.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentInboxTable, agentRunTriggersTable } from '../postgres/schema.ts';
import { inboxWork } from './inbox-work.ts';
import { awaitsNewSession } from './session-change.ts';
import type { AgentDeliveryRow } from './store.ts';
import { nextWakeState } from './wake-pause.ts';

export const turnCutSource = 'turn_cut';

export function turnCutCause(summary: Pick<AgentTurnSummary, 'failureKind'>) {
    const { failureKind } = summary;
    return failureKind === 'restart' || failureKind === 'update' ? failureKind : null;
}

export async function judgeTurnCut(
    tx: HausDatabase,
    state: AgentDeliveryRow,
    summary: AgentTurnSummary
) {
    const cause = turnCutCause(summary);
    if (!cause || summary.status === 'completed' || (await tidiesMemory(tx, summary))) {
        return summary;
    }
    const pauses =
        cause === 'restart' &&
        nextWakeState(state, { ...summary, rateLimitStreak: 0 }, new Date()).pausedAt !== null;
    const losesSession = summary.outputProduced && (await awaitsNewSession(tx, state));
    const status = pauses || losesSession ? 'failed' : 'interrupted';
    return { ...summary, status } satisfies AgentTurnSummary;
}

export function endedBeforeCut(summary: AgentTurnSummary) {
    if (!turnCutCause(summary)) {
        return summary;
    }
    return {
        ...summary,
        failureCode: undefined,
        failureFingerprint: undefined,
        failureKind: undefined,
        status: 'interrupted',
    } satisfies AgentTurnSummary;
}

export async function queueTurnContinuation(
    tx: HausDatabase,
    run: { agentId: string; runId: string; serverId: string },
    cause: AgentTurnCutAttention['cause']
) {
    const attention: AgentTurnCutAttention = { cause };
    await inboxWork.enqueue(tx, {
        agentId: run.agentId,
        chatId: null,
        content: JSON.stringify(attention),
        dedupeKey: `turn-cut:${run.runId}`,
        serverId: run.serverId,
        source: turnCutSource,
    });
}

export async function retireTurnContinuation(tx: HausDatabase, agentId: string) {
    await tx
        .update(agentInboxTable)
        .set({ seenAt: new Date(), state: 'seen' })
        .where(
            and(
                eq(agentInboxTable.agentId, agentId),
                eq(agentInboxTable.source, turnCutSource),
                eq(agentInboxTable.state, 'queued')
            )
        );
}

export function decodeTurnCut(content: string) {
    return agentTurnCutAttentionSchema.parse(JSON.parse(content));
}

async function tidiesMemory(db: HausDatabase, run: { agentId: string; runId: string }) {
    const [trigger] = await db
        .select({ source: agentRunTriggersTable.source })
        .from(agentRunTriggersTable)
        .where(
            and(
                eq(agentRunTriggersTable.agentId, run.agentId),
                eq(agentRunTriggersTable.runId, run.runId)
            )
        )
        .limit(1);
    return trigger?.source === memoryTidySource;
}
