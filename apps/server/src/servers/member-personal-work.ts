import { and, eq } from 'drizzle-orm';
import { visibleChats } from '../chats/chat-visibility.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    channelMembersTable,
    chatReadsTable,
    chatsTable,
    taskFollowsTable,
} from '../postgres/schema.ts';

type PersonalWorkWriter = Pick<HausDatabase, 'delete' | 'select'>;

export async function clearPersonalWork(db: PersonalWorkWriter, serverId: string, userId: string) {
    const departed = await db
        .select({ id: chatsTable.id })
        .from(chatsTable)
        .where(and(eq(chatsTable.serverId, serverId), visibleChats(userId)));

    await db
        .delete(channelMembersTable)
        .where(
            and(eq(channelMembersTable.serverId, serverId), eq(channelMembersTable.userId, userId))
        );
    await db
        .delete(chatReadsTable)
        .where(and(eq(chatReadsTable.serverId, serverId), eq(chatReadsTable.readerUserId, userId)));
    await db
        .delete(taskFollowsTable)
        .where(and(eq(taskFollowsTable.serverId, serverId), eq(taskFollowsTable.userId, userId)));

    return departed.map((chat) => chat.id);
}
