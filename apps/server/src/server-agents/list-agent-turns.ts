import { type AgentTurnsInput, agentTurnActivitySummarySchema } from '@haus/api';
import { and, desc, eq, isNull, type SQL } from 'drizzle-orm';
import { visibleChats } from '../chats/chat-visibility.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentRunTriggersTable, agentTurnsTable, chatsTable } from '../postgres/schema.ts';
import type { HausUser } from '../users/haus-user.ts';
import { requireMemberAgent } from './agent-delivery-control.ts';
import { resolveAgentTurnTriggers } from './agent-turn-trigger-previews.ts';

export async function listAgentTurns(
    db: HausDatabase,
    member: HausUser | null,
    input: AgentTurnsInput
) {
    await requireMemberAgent(db, member, input);

    return await readSettledTurns(db, member, {
        serverId: input.serverId,
        limit: input.limit,
        orderBy: [desc(agentTurnsTable.startedAt)],
        where: and(
            eq(agentTurnsTable.serverId, input.serverId),
            eq(agentTurnsTable.agentId, input.agentId),
            input.runId ? eq(agentTurnsTable.runId, input.runId) : undefined
        ),
    });
}

export async function readSettledTurns(
    db: HausDatabase,
    member: HausUser | null,
    query: { limit: number; orderBy: SQL[]; serverId: string; where: SQL | undefined }
) {
    const rows = await db
        .select({
            activity: agentTurnsTable.activity,
            agentId: agentTurnsTable.agentId,
            endedAt: agentTurnsTable.endedAt,
            failureKind: agentTurnsTable.failureKind,
            messageCount: agentTurnsTable.messageCount,
            outputProduced: agentTurnsTable.outputProduced,
            runId: agentTurnsTable.runId,
            startedAt: agentTurnsTable.startedAt,
            status: agentTurnsTable.status,
            summary: agentTurnsTable.summary,
            tokenUsageReported: agentTurnsTable.tokenUsageReported,
            totalTokens: agentTurnsTable.totalTokens,
            triggerChatId: agentRunTriggersTable.chatId,
            triggerSource: agentRunTriggersTable.source,
            triggerVisibleChatId: chatsTable.id,
            triggerWorkId: agentRunTriggersTable.workId,
        })
        .from(agentTurnsTable)
        .leftJoin(
            agentRunTriggersTable,
            and(
                eq(agentRunTriggersTable.serverId, agentTurnsTable.serverId),
                eq(agentRunTriggersTable.agentId, agentTurnsTable.agentId),
                eq(agentRunTriggersTable.runId, agentTurnsTable.runId)
            )
        )
        .leftJoin(
            chatsTable,
            and(
                eq(chatsTable.serverId, agentRunTriggersTable.serverId),
                eq(chatsTable.id, agentRunTriggersTable.chatId),
                isNull(chatsTable.deletedAt),
                visibleChats(member?.id ?? '')
            )
        )
        .where(query.where)
        .orderBy(...query.orderBy)
        .limit(query.limit);

    const triggers = await resolveAgentTurnTriggers(
        db,
        query.serverId,
        rows.map((row) =>
            row.triggerSource && row.triggerWorkId
                ? {
                      agentId: row.agentId,
                      chatId: row.triggerChatId,
                      runId: row.runId,
                      source: row.triggerSource,
                      summary: row.summary,
                      visible: row.triggerVisibleChatId !== null,
                      workId: row.triggerWorkId,
                  }
                : null
        )
    );
    return rows.map(
        (
            {
                tokenUsageReported,
                totalTokens,
                triggerChatId: _chat,
                triggerSource: _source,
                triggerVisibleChatId: _visible,
                triggerWorkId: _work,
                ...row
            },
            index
        ) => ({
            ...row,
            activity: agentTurnActivitySummarySchema.parse(row.activity),
            endedAt: row.endedAt.toISOString(),
            startedAt: row.startedAt.toISOString(),
            totalTokens: tokenUsageReported ? totalTokens : null,
            trigger: triggers[index] ?? null,
        })
    );
}
