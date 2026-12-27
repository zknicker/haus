import { and, asc, eq, isNull } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, channelMembersTable } from '../postgres/schema.ts';

type Reader = Pick<HausDatabase, 'select'>;

export type ChannelMember = { agentId: string } | { userId: string };

export async function isChannelMember(
    db: Reader,
    input: ChannelMember & { chatId: string; serverId: string }
) {
    const [row] = await db
        .select({ chatId: channelMembersTable.chatId })
        .from(channelMembersTable)
        .where(channelMemberRow(input))
        .limit(1);
    return row !== undefined;
}

export async function listChannelCaptains(db: Reader, input: { chatId: string; serverId: string }) {
    return await db
        .select({
            handle: agentsTable.handle,
            homeProjectId: agentsTable.homeProjectId,
            id: agentsTable.id,
        })
        .from(channelMembersTable)
        .innerJoin(
            agentsTable,
            and(
                eq(agentsTable.serverId, channelMembersTable.serverId),
                eq(agentsTable.id, channelMembersTable.agentId)
            )
        )
        .where(
            and(
                eq(channelMembersTable.serverId, input.serverId),
                eq(channelMembersTable.chatId, input.chatId),
                eq(agentsTable.kind, 'captain'),
                isNull(agentsTable.retiredAt)
            )
        )
        .orderBy(asc(agentsTable.createdAt), asc(agentsTable.id));
}

export function channelMemberRow(input: ChannelMember & { chatId: string; serverId: string }) {
    return and(
        eq(channelMembersTable.serverId, input.serverId),
        eq(channelMembersTable.chatId, input.chatId),
        'agentId' in input
            ? eq(channelMembersTable.agentId, input.agentId)
            : eq(channelMembersTable.userId, input.userId)
    );
}
