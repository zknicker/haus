import type { MessageChannelPost } from '@haus/api';
import { and, asc, eq, inArray, isNotNull, isNull, ne, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { HausDatabase } from '../postgres/connection.ts';
import { chatMessagesTable, chatsTable, messageCausesTable } from '../postgres/schema.ts';

type Reader = Pick<HausDatabase, 'select'>;

const asked = alias(chatMessagesTable, 'asked');
const post = alias(chatMessagesTable, 'post');

export async function readMessageChannelPosts(db: Reader, serverId: string, messageIds: string[]) {
    const posts = new Map<string, MessageChannelPost[]>();
    if (messageIds.length === 0) {
        return posts;
    }
    const rows = await selectChannelPosts(
        db,
        serverId,
        inArray(messageCausesTable.askedMessageId, messageIds)
    );
    for (const { askedMessageId, channelName, chatId, messageId } of rows) {
        if (!channelName) {
            throw new Error(`Channel ${chatId} has no name.`);
        }
        posts.set(askedMessageId, [
            ...(posts.get(askedMessageId) ?? []),
            { channelName, chatId, messageId },
        ]);
    }
    return posts;
}

export async function findPersonAsked(
    db: Reader,
    input: { postMessageId: string; serverId: string }
) {
    const [row] = await selectChannelPosts(
        db,
        input.serverId,
        eq(messageCausesTable.messageId, input.postMessageId)
    );
    return row ? { chatId: row.askedChatId, messageId: row.askedMessageId } : null;
}

async function selectChannelPosts(db: Reader, serverId: string, filter: SQL) {
    return await db
        .select({
            askedChatId: asked.chatId,
            askedMessageId: asked.id,
            channelName: chatsTable.name,
            chatId: post.chatId,
            messageId: post.id,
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
        .where(
            and(
                eq(messageCausesTable.serverId, serverId),
                filter,
                isNotNull(asked.authorUserId),
                ne(post.chatId, asked.chatId),
                eq(chatsTable.kind, 'channel'),
                isNull(chatsTable.deletedAt)
            )
        )
        .orderBy(asc(post.createdAt), asc(post.id));
}
