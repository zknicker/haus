import type { ChatMessage, MessageChannelPost } from '@haus/api';
import { and, asc, eq, inArray, isNull, ne, or, type SQL, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    agentsTable,
    chatMessagesTable,
    chatsTable,
    messageCausesTable,
} from '../postgres/schema.ts';

type Reader = Pick<HausDatabase, 'select'>;

export interface MessageExchange {
    channelPosts: MessageChannelPost[];
    sentFrom?: ChatMessage['sentFrom'];
}

const asked = alias(chatMessagesTable, 'asked');
const askedChat = alias(chatsTable, 'asked_chat');
const post = alias(chatMessagesTable, 'post');

export async function readMessageExchanges(db: Reader, serverId: string, messageIds: string[]) {
    const exchanges = new Map<string, MessageExchange>(
        messageIds.map((id) => [id, { channelPosts: [] }])
    );
    if (messageIds.length === 0) {
        return exchanges;
    }
    const rows = await selectSentMessages(
        db,
        serverId,
        or(
            inArray(messageCausesTable.askedMessageId, messageIds),
            inArray(messageCausesTable.messageId, messageIds)
        )
    );
    for (const row of rows) {
        exchanges.get(row.askedMessageId)?.channelPosts.push(toChannelPost(row));
        const sent = exchanges.get(row.messageId);
        if (sent && row.askedKind !== 'task') {
            sent.sentFrom = { chatId: row.askedChatId, messageId: row.askedMessageId };
        }
    }
    return exchanges;
}

export async function findSentFrom(db: Reader, input: { messageId: string; serverId: string }) {
    const [row] = await selectSentMessages(
        db,
        input.serverId,
        eq(messageCausesTable.messageId, input.messageId)
    );
    return row && row.askedKind !== 'task'
        ? { chatId: row.askedChatId, messageId: row.askedMessageId }
        : null;
}

type SentMessage = Awaited<ReturnType<typeof selectSentMessages>>[number];

function toChannelPost(sent: SentMessage) {
    const { captainAgentId, chatId, content, createdAt, messageId, name } = sent;
    if (!name) {
        throw new Error(`Chat ${chatId} has no name.`);
    }
    return {
        ...(captainAgentId
            ? { captain: { agentId: captainAgentId, content, createdAt: createdAt.toISOString() } }
            : {}),
        channelName: name,
        chatId,
        messageId,
    } satisfies MessageChannelPost;
}

async function selectSentMessages(db: Reader, serverId: string, filter: SQL | undefined) {
    return await db
        .select({
            askedChatId: asked.chatId,
            askedKind: askedChat.kind,
            askedMessageId: asked.id,
            captainAgentId: chatsTable.captainAgentId,
            chatId: post.chatId,
            content: post.content,
            createdAt: post.createdAt,
            messageId: post.id,
            name: sql<string | null>`coalesce(${chatsTable.name}, ${agentsTable.displayName})`,
        })
        .from(messageCausesTable)
        .innerJoin(
            asked,
            and(
                eq(asked.serverId, messageCausesTable.serverId),
                eq(asked.id, messageCausesTable.askedMessageId)
            )
        )
        .innerJoin(
            askedChat,
            and(
                eq(askedChat.serverId, asked.serverId),
                eq(askedChat.id, asked.chatId),
                isNull(askedChat.deletedAt)
            )
        )
        .innerJoin(
            post,
            and(
                eq(post.serverId, messageCausesTable.serverId),
                eq(post.id, messageCausesTable.messageId)
            )
        )
        .innerJoin(
            chatsTable,
            and(eq(chatsTable.serverId, post.serverId), eq(chatsTable.id, post.chatId))
        )
        .leftJoin(
            agentsTable,
            and(
                eq(agentsTable.serverId, chatsTable.serverId),
                eq(agentsTable.id, chatsTable.captainAgentId)
            )
        )
        .where(
            and(
                eq(messageCausesTable.serverId, serverId),
                filter,
                ne(post.chatId, asked.chatId),
                inArray(chatsTable.kind, ['channel', 'captain']),
                isNull(chatsTable.deletedAt)
            )
        )
        .orderBy(asc(post.createdAt), asc(post.id));
}
