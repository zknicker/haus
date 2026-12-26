import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { listChannelCaptains } from '../channels/channel-members.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, channelMembersTable, serverMembershipsTable } from '../postgres/schema.ts';

export async function readRoutingAgents(
    db: HausDatabase,
    serverId: string,
    chatId: string,
    mentionedAgentIds: readonly string[] = []
) {
    const captains = await listChannelCaptains(db, { chatId, serverId });
    const agentIds = [...new Set([...captains.map((agent) => agent.id), ...mentionedAgentIds])];
    if (agentIds.length === 0) {
        return [];
    }
    return await db
        .select({
            id: agentsTable.id,
            handle: agentsTable.handle,
            name: agentsTable.displayName,
            description: agentsTable.description,
        })
        .from(agentsTable)
        .where(
            and(
                eq(agentsTable.serverId, serverId),
                isNull(agentsTable.retiredAt),
                eq(agentsTable.kind, 'captain'),
                inArray(agentsTable.id, agentIds)
            )
        )
        .orderBy(asc(agentsTable.id))
        .limit(33);
}

export async function readChannelHumanIds(db: HausDatabase, serverId: string, chatId: string) {
    const rows = await db
        .select({ userId: serverMembershipsTable.userId })
        .from(channelMembersTable)
        .innerJoin(
            serverMembershipsTable,
            and(
                eq(serverMembershipsTable.serverId, channelMembersTable.serverId),
                eq(serverMembershipsTable.userId, channelMembersTable.userId)
            )
        )
        .where(
            and(
                eq(channelMembersTable.serverId, serverId),
                eq(channelMembersTable.chatId, chatId),
                isNull(serverMembershipsTable.revokedAt)
            )
        )
        .orderBy(asc(serverMembershipsTable.userId));
    return rows.map((row) => row.userId);
}
