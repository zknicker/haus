import { and, desc, eq, isNotNull, type SQL, sql } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    agentDeliveryTable,
    chatMessagesTable as message,
    usersTable,
    agentInboxExactVisibilityTable as visibility,
} from '../postgres/schema.ts';

export async function readChatEngagements(
    db: HausDatabase,
    input: { chatId: string; serverId: string }
) {
    return await selectEngagements(
        db,
        and(
            eq(visibility.serverId, input.serverId),
            eq(visibility.chatId, input.chatId),
            activeRun()
        )
    );
}

export async function readActiveRunEngagements(
    db: HausDatabase,
    input: { agentId: string; runId: string; serverId: string }
) {
    return await selectEngagements(db, and(runFilter(input), activeRun()));
}

export async function readSettledRunEngagements(
    db: HausDatabase,
    input: { agentId: string; runId: string; serverId: string }
) {
    return await selectEngagements(db, runFilter(input));
}

export async function readActiveRunRequest(
    db: HausDatabase,
    input: { agentId: string; runId: string; serverId: string }
) {
    const [row] = await db
        .select({ content: message.content, id: message.id, requester: usersTable.displayName })
        .from(visibility)
        .innerJoin(
            message,
            and(eq(message.serverId, visibility.serverId), eq(message.id, visibility.messageId))
        )
        .leftJoin(usersTable, eq(usersTable.id, message.authorUserId))
        .where(and(runFilter(input), activeRun(), engagingMessage()))
        .orderBy(desc(message.createdAt), desc(message.sequence))
        .limit(1);
    return row ?? null;
}

async function selectEngagements(db: HausDatabase, filter: SQL | undefined) {
    const rows = await db
        .select({
            agentId: visibility.agentId,
            chatId: visibility.chatId,
            runId: visibility.servedRunId,
            startedAt: sql<
                Date | string
            >`min(coalesce(${visibility.servedAt}, ${visibility.createdAt}))`,
        })
        .from(visibility)
        .innerJoin(
            message,
            and(eq(message.serverId, visibility.serverId), eq(message.id, visibility.messageId))
        )
        .where(and(filter, engagingMessage()))
        .groupBy(visibility.agentId, visibility.chatId, visibility.servedRunId);
    return rows
        .flatMap((row) =>
            row.runId
                ? [
                      {
                          agentId: row.agentId,
                          chatId: row.chatId,
                          runId: row.runId,
                          startedAt: new Date(row.startedAt).toISOString(),
                      },
                  ]
                : []
        )
        .sort((left, right) => left.startedAt.localeCompare(right.startedAt));
}

function engagingMessage() {
    const lastOwnSequence = sql`coalesce((
        select max(own.sequence) from chat_messages own
        where own.server_id = ${message.serverId}
          and own.chat_id = ${message.chatId}
          and own.author_agent_id = ${visibility.agentId}
          and (own.completes_reply or own.run_id is distinct from ${visibility.servedRunId})
    ), 0)`;
    return and(
        isNotNull(visibility.servedRunId),
        isNotNull(message.authorUserId),
        sql`exists (
            select 1 from chats c
            where c.server_id = ${visibility.serverId} and c.id = ${visibility.chatId}
              and (c.kind <> 'captain' or c.captain_agent_id = ${visibility.agentId})
        )`,
        sql`${message.sequence} > ${lastOwnSequence}`
    );
}

function runFilter(input: { agentId: string; runId: string; serverId: string }) {
    return and(
        eq(visibility.serverId, input.serverId),
        eq(visibility.agentId, input.agentId),
        eq(visibility.servedRunId, input.runId)
    );
}

function activeRun() {
    return sql`(${visibility.agentId}, ${visibility.servedRunId}) in (
        select ${agentDeliveryTable.agentId}, ${agentDeliveryTable.activeRunId}
        from ${agentDeliveryTable}
        where ${agentDeliveryTable.serverId} = ${visibility.serverId}
          and ${agentDeliveryTable.activeRunId} is not null
          and ${agentDeliveryTable.acceptedAt} is not null
    )`;
}
