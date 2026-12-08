import { and, eq, gt, ne, or, sql } from 'drizzle-orm';
import { advanceSeenCursor, readAgentInboxCursor } from '../agent-delivery/cursors.ts';
import { readAgentChatRead } from '../agent-reads/agent-chat-reads.ts';
import type { ResolvedRunner } from '../computers/runner-credentials.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    agentInboxExactVisibilityTable,
    agentInboxTable,
    chatMessagesTable,
    chatsTable,
} from '../postgres/schema.ts';

export interface FreshnessScope {
    after: number;
    chatId: string;
    generation: number;
    kind: string;
    latest: number;
    runner: ResolvedRunner;
    seen: number;
    sessionSeen: number;
}

export async function readFreshnessScope(
    db: HausDatabase,
    runner: ResolvedRunner,
    chatId: string
): Promise<FreshnessScope | null> {
    const [chat] = await db
        .select({ kind: chatsTable.kind, latest: chatsTable.lastMessageSequence })
        .from(chatsTable)
        .where(and(eq(chatsTable.serverId, runner.serverId), eq(chatsTable.id, chatId)))
        .limit(1);
    if (!chat) {
        return null;
    }
    const cursor = await readAgentInboxCursor(db, { ...runner, chatId });
    const read = await readAgentChatRead(db, { ...runner, chatId });
    const seen = Math.max(cursor.seen, read);
    return {
        after: Math.max(seen, cursor.heldThrough),
        chatId,
        generation: cursor.generation,
        kind: chat.kind,
        latest: chat.latest,
        runner,
        seen,
        sessionSeen: cursor.seen,
    };
}

export function unseenAttention(scope: FreshnessScope, after: number) {
    const { chatId, generation, runner } = scope;
    return and(
        eq(chatMessagesTable.serverId, runner.serverId),
        eq(chatMessagesTable.chatId, chatId),
        gt(chatMessagesTable.sequence, after),
        or(
            sql`${chatMessagesTable.authorUserId} is not null`,
            and(
                sql`${chatMessagesTable.authorAgentId} is not null`,
                ne(chatMessagesTable.authorAgentId, runner.agentId)
            )
        ),
        sql`not exists (
            select 1 from ${agentInboxExactVisibilityTable} exact_visibility
            where exact_visibility.server_id = ${runner.serverId}
              and exact_visibility.agent_id = ${runner.agentId}
              and exact_visibility.session_generation = ${generation}
              and exact_visibility.chat_id = ${chatId}
              and exact_visibility.message_id = ${chatMessagesTable.id}
              and (
                exact_visibility.seen_at is not null
                or exact_visibility.served_run_id = ${runner.runId}
              )
        )`,
        scope.kind === 'task'
            ? undefined
            : sql`exists (
                select 1 from ${agentInboxTable} delivered
                where delivered.server_id = ${runner.serverId}
                  and delivered.agent_id = ${runner.agentId}
                  and delivered.dedupe_key = ${chatMessagesTable.id}
            )`
    );
}

export async function advanceSeenThroughVisible(db: HausDatabase, scope: FreshnessScope) {
    let through = scope.latest;
    if (scope.after > scope.seen) {
        const [gap] = await db
            .select({ first: sql<number | null>`min(${chatMessagesTable.sequence})::int` })
            .from(chatMessagesTable)
            .where(unseenAttention(scope, scope.seen));
        if (gap?.first != null) {
            through = gap.first - 1;
        }
    }
    await advanceSeenCursor(db, {
        agentId: scope.runner.agentId,
        chatId: scope.chatId,
        sequence: through,
        serverId: scope.runner.serverId,
    });
}
