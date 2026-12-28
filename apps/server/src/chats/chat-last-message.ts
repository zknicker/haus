import type { ChatLastMessage } from '@haus/api';
import { and, desc, eq, type SQL, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, chatMessagesTable, chatsTable, usersTable } from '../postgres/schema.ts';
import { readStoredAuthorIdentity } from './message-shape.ts';

const lastMessageAgentsTable = alias(agentsTable, 'last_message_agent');
const lastMessageUsersTable = alias(usersTable, 'last_message_user');

export interface StoredChatLastMessage {
    authorAgentDisplayName: string | null;
    authorAgentId: string | null;
    authorUserDisplayName: string | null;
    authorUserId: string | null;
    content: string | null;
    createdAt: Date | null;
}

export function chatLastMessageLateral(db: HausDatabase, scope?: SQL) {
    return db
        .select({
            authorAgentDisplayName: sql<string | null>`${lastMessageAgentsTable.displayName}`.as(
                'author_agent_display_name'
            ),
            authorAgentId: sql<string | null>`${chatMessagesTable.authorAgentId}`.as(
                'author_agent_id'
            ),
            authorUserDisplayName: sql<string | null>`${lastMessageUsersTable.displayName}`.as(
                'author_user_display_name'
            ),
            authorUserId: sql<string | null>`${chatMessagesTable.authorUserId}`.as(
                'author_user_id'
            ),
            content: chatMessagesTable.content,
            createdAt: chatMessagesTable.createdAt,
        })
        .from(chatMessagesTable)
        .leftJoin(
            lastMessageAgentsTable,
            and(
                eq(lastMessageAgentsTable.serverId, chatMessagesTable.serverId),
                eq(lastMessageAgentsTable.id, chatMessagesTable.authorAgentId)
            )
        )
        .leftJoin(
            lastMessageUsersTable,
            eq(lastMessageUsersTable.id, chatMessagesTable.authorUserId)
        )
        .where(
            and(
                eq(chatMessagesTable.serverId, chatsTable.serverId),
                eq(chatMessagesTable.chatId, chatsTable.id),
                sql`(
                    ${chatsTable.captainAgentId} is null
                    or ${chatMessagesTable.authorAgentId} is null
                    or ${chatMessagesTable.authorAgentId} = ${chatsTable.captainAgentId}
                )`,
                scope
            )
        )
        .orderBy(desc(chatMessagesTable.sequence))
        .limit(1)
        .as('chat_last_message');
}

export function toChatLastMessage(row: StoredChatLastMessage | null) {
    if (row === null || row.content === null || row.createdAt === null) {
        return null;
    }
    const author = readStoredAuthorIdentity(row);
    if (!author) {
        return null;
    }
    return {
        authorDisplayName: author.displayName,
        content: row.content,
        createdAt: row.createdAt.toISOString(),
    } satisfies ChatLastMessage | null;
}
