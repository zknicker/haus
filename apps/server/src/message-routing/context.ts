import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { listHearers } from '../agent-delivery/hearing.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    agentsTable,
    channelParticipantsTable,
    serverMembershipsTable,
} from '../postgres/schema.ts';

/**
 * The Agents Jev sees in a channel: its hearers, the only ones a
 * judgment may narrow (ADR 0030), plus any Agent the message @mentions, who
 * receives it whatever Jev decides.
 */
export async function readRoutingAgents(
    db: HausDatabase,
    serverId: string,
    chatId: string,
    mentionedAgentIds: readonly string[] = []
) {
    const hearers = await listHearers(db, { projectId: chatId, serverId });
    const agentIds = [...new Set([...hearers.map((agent) => agent.id), ...mentionedAgentIds])];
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

/**
 * The channel's human members: participant rows whose Server membership is not
 * revoked. Channel visibility and write access come from these same rows.
 */
export async function readChannelHumanIds(db: HausDatabase, serverId: string, chatId: string) {
    const rows = await db
        .select({ userId: channelParticipantsTable.userId })
        .from(channelParticipantsTable)
        .innerJoin(
            serverMembershipsTable,
            and(
                eq(serverMembershipsTable.serverId, channelParticipantsTable.serverId),
                eq(serverMembershipsTable.userId, channelParticipantsTable.userId)
            )
        )
        .where(
            and(
                eq(channelParticipantsTable.serverId, serverId),
                eq(channelParticipantsTable.chatId, chatId),
                isNull(serverMembershipsTable.revokedAt)
            )
        )
        .orderBy(asc(channelParticipantsTable.userId));
    return rows.map((row) => row.userId);
}
