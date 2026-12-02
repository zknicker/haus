import { and, count, eq } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentInboxTable, agentRunTriggersTable, agentTurnsTable } from '../postgres/schema.ts';
import { memoryTidySource } from './memory-tidy-queue.ts';

export const memoryTidyAttempts = 3;

export async function settleMemoryTidyFailure(
    tx: HausDatabase,
    run: { agentId: string; runId: string; serverId: string }
) {
    const [trigger] = await tx
        .select({ workId: agentRunTriggersTable.workId })
        .from(agentRunTriggersTable)
        .where(
            and(
                eq(agentRunTriggersTable.serverId, run.serverId),
                eq(agentRunTriggersTable.agentId, run.agentId),
                eq(agentRunTriggersTable.runId, run.runId),
                eq(agentRunTriggersTable.source, memoryTidySource)
            )
        )
        .limit(1);
    if (!trigger) {
        return false;
    }
    const [failed] = await tx
        .select({ total: count() })
        .from(agentTurnsTable)
        .innerJoin(
            agentRunTriggersTable,
            and(
                eq(agentRunTriggersTable.serverId, agentTurnsTable.serverId),
                eq(agentRunTriggersTable.agentId, agentTurnsTable.agentId),
                eq(agentRunTriggersTable.runId, agentTurnsTable.runId)
            )
        )
        .where(
            and(
                eq(agentTurnsTable.agentId, run.agentId),
                eq(agentTurnsTable.status, 'failed'),
                eq(agentRunTriggersTable.workId, trigger.workId)
            )
        );
    if ((failed?.total ?? 0) >= memoryTidyAttempts) {
        await tx
            .update(agentInboxTable)
            .set({
                seenAt: new Date(),
                state: 'seen',
                undeliveredReason: `The memory tidy failed ${memoryTidyAttempts} times.`,
            })
            .where(
                and(
                    eq(agentInboxTable.agentId, run.agentId),
                    eq(agentInboxTable.dedupeKey, trigger.workId),
                    eq(agentInboxTable.state, 'queued')
                )
            );
    }
    return true;
}
