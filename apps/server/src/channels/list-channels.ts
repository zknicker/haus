import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    agentsTable,
    channelMembersTable,
    chatsTable,
    serverMembershipsTable,
} from '../postgres/schema.ts';

export async function listChannels(
    db: Pick<HausDatabase, 'select'>,
    { serverId }: { serverId: string }
) {
    const channels = await db
        .select({
            archivedAt: chatsTable.archivedAt,
            id: chatsTable.id,
            lastActivityAt: chatsTable.lastActivityAt,
            name: sql<string>`${chatsTable.name}`,
        })
        .from(chatsTable)
        .where(
            and(
                eq(chatsTable.serverId, serverId),
                eq(chatsTable.kind, 'channel'),
                isNull(chatsTable.deletedAt)
            )
        )
        .orderBy(asc(chatsTable.name));
    const captains = await db
        .select({
            agentId: agentsTable.id,
            chatId: channelMembersTable.chatId,
            handle: agentsTable.handle,
        })
        .from(channelMembersTable)
        .innerJoin(
            agentsTable,
            and(
                eq(agentsTable.serverId, channelMembersTable.serverId),
                eq(agentsTable.id, channelMembersTable.agentId)
            )
        )
        .where(eq(channelMembersTable.serverId, serverId))
        .orderBy(asc(agentsTable.handle));
    const people = await db
        .select({
            chatId: channelMembersTable.chatId,
            handle: serverMembershipsTable.handle,
            userId: serverMembershipsTable.userId,
        })
        .from(channelMembersTable)
        .innerJoin(
            serverMembershipsTable,
            and(
                eq(serverMembershipsTable.serverId, channelMembersTable.serverId),
                eq(serverMembershipsTable.userId, channelMembersTable.userId)
            )
        )
        .where(eq(channelMembersTable.serverId, serverId))
        .orderBy(asc(serverMembershipsTable.handle));
    return channels.map((channel) => ({
        ...channel,
        captains: captains
            .filter(({ chatId }) => chatId === channel.id)
            .map(({ agentId, handle }) => ({ agentId, handle })),
        people: people
            .filter(({ chatId }) => chatId === channel.id)
            .map(({ handle, userId }) => ({ handle, userId })),
    }));
}
