import type { AgentTurnSummary } from '@haus/api';
import { and, eq, sql } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { createOpaqueId } from '../postgres/opaque-id.ts';
import { agentRunTriggersTable, agentsTable, agentTurnsTable } from '../postgres/schema.ts';

export async function recordAgentTurnSummary(
    db: HausDatabase,
    computerId: string,
    summary: AgentTurnSummary,
    { settles = true }: { settles?: boolean } = {}
) {
    const [agent] = await db
        .select({ serverId: agentsTable.serverId })
        .from(agentsTable)
        .where(and(eq(agentsTable.id, summary.agentId), eq(agentsTable.computerId, computerId)))
        .limit(1);
    if (!agent) {
        return;
    }

    const outcome = turnOutcome(summary);
    const turn = db.insert(agentTurnsTable).values({
        ...outcome,
        agentId: summary.agentId,
        computerId,
        id: createOpaqueId('atn'),
        runId: summary.runId,
        serverId: agent.serverId,
        startedAt: new Date(summary.startedAt),
    });
    await (settles
        ? turn.onConflictDoUpdate({
              set: { ...outcome, reportedAt: new Date() },
              target: [agentTurnsTable.serverId, agentTurnsTable.agentId, agentTurnsTable.runId],
          })
        : turn.onConflictDoNothing());
}

function turnOutcome(summary: AgentTurnSummary) {
    const usage = summary.tokenUsage;
    return {
        activity: summary.activity,
        cacheReadTokens: usage?.cacheReadTokens ?? 0,
        cacheWriteTokens: usage?.cacheWriteTokens ?? 0,
        endedAt: new Date(summary.endedAt),
        failureKind: summary.failureKind ?? null,
        inputTokens: usage?.inputTokens ?? 0,
        messageCount: summary.messageCount,
        modelId: summary.modelId,
        outputProduced: summary.outputProduced,
        outputTokens: usage?.outputTokens ?? 0,
        runtimeId: summary.runtimeId,
        status: summary.status,
        summary: summary.summary,
        tokenUsageReported: usage !== null,
        totalTokens: usage?.totalTokens ?? 0,
    };
}

export async function recordRunTrigger(
    db: HausDatabase,
    run: { agentId: string; runId: string; serverId: string },
    first: { chatId: string | null; dedupeKey: string; source: string }
) {
    await db
        .insert(agentRunTriggersTable)
        .values({
            ...run,
            chatId: first.chatId,
            placementGeneration: sql`(select ${agentsTable.placementGeneration} from ${agentsTable}
                where ${agentsTable.serverId} = ${run.serverId} and ${agentsTable.id} = ${run.agentId})`,
            resetGeneration: sql`(select ${agentsTable.resetGeneration} from ${agentsTable}
                where ${agentsTable.serverId} = ${run.serverId} and ${agentsTable.id} = ${run.agentId})`,
            source: first.source,
            workId: first.dedupeKey,
        })
        .onConflictDoNothing();
}
