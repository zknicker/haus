import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { openAgentChatRead } from '../agent-reads/agent-chat-reads.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    agentsTable,
    channelMembersTable,
    chatReadsTable,
    chatsTable,
    serverMembershipsTable,
} from '../postgres/schema.ts';
import {
    ChannelDeniedError,
    ChannelMemberNotFoundError,
    ChannelMemberRetiredError,
} from './channel-errors.ts';

interface Channel {
    chatId: string;
    serverId: string;
}

export async function insertChannelMembers(
    tx: HausDatabase,
    input: Channel & { agentIds: readonly string[]; userIds: readonly string[] }
) {
    const { chatId, serverId } = input;
    const agentIds = [...new Set(input.agentIds)];
    const userIds = [...new Set(input.userIds)];
    await requireAddableCaptains(tx, { agentIds, serverId });
    await requireAddablePeople(tx, { serverId, userIds });
    if (agentIds.length + userIds.length === 0) {
        return false;
    }
    const added = await tx
        .insert(channelMembersTable)
        .values([
            ...agentIds.map((agentId) => ({ agentId, chatId, serverId })),
            ...userIds.map((userId) => ({ chatId, serverId, userId })),
        ])
        .onConflictDoNothing()
        .returning({ agentId: channelMembersTable.agentId, userId: channelMembersTable.userId });
    for (const { agentId, userId } of added) {
        if (agentId) {
            await openAgentChatRead(tx, { agentId, chatId, serverId });
        }
        if (userId) {
            await openPersonChatRead(tx, { chatId, serverId, userId });
        }
    }
    return added.length > 0;
}

async function requireAddableCaptains(
    tx: HausDatabase,
    input: { agentIds: string[]; serverId: string }
) {
    if (input.agentIds.length === 0) {
        return;
    }
    const agents = await tx
        .select({
            handle: agentsTable.handle,
            kind: agentsTable.kind,
            retiredAt: agentsTable.retiredAt,
        })
        .from(agentsTable)
        .where(
            and(eq(agentsTable.serverId, input.serverId), inArray(agentsTable.id, input.agentIds))
        );
    if (agents.length !== input.agentIds.length) {
        throw new ChannelMemberNotFoundError();
    }
    if (agents.some(({ kind }) => kind !== 'captain')) {
        throw new ChannelDeniedError('A Task’s Agent can’t be in a channel.');
    }
    const retired = agents.filter(({ retiredAt }) => retiredAt !== null);
    if (retired.length > 0) {
        throw new ChannelMemberRetiredError(retired.map(({ handle }) => handle));
    }
}

async function requireAddablePeople(
    tx: HausDatabase,
    input: { serverId: string; userIds: string[] }
) {
    if (input.userIds.length === 0) {
        return;
    }
    const people = await tx
        .select({ userId: serverMembershipsTable.userId })
        .from(serverMembershipsTable)
        .where(
            and(
                eq(serverMembershipsTable.serverId, input.serverId),
                inArray(serverMembershipsTable.userId, input.userIds),
                isNull(serverMembershipsTable.revokedAt)
            )
        );
    if (people.length !== input.userIds.length) {
        throw new ChannelMemberNotFoundError();
    }
}

async function openPersonChatRead(tx: HausDatabase, input: Channel & { userId: string }) {
    const [channel] = await tx
        .select({ lastMessageSequence: chatsTable.lastMessageSequence })
        .from(chatsTable)
        .where(and(eq(chatsTable.serverId, input.serverId), eq(chatsTable.id, input.chatId)));
    if (!channel) {
        throw new Error(`Channel ${input.chatId} disappeared while someone joined it.`);
    }
    await tx
        .insert(chatReadsTable)
        .values({
            chatId: input.chatId,
            readerUserId: input.userId,
            sequence: channel.lastMessageSequence,
            serverId: input.serverId,
        })
        .onConflictDoUpdate({
            set: {
                sequence: sql`greatest(${chatReadsTable.sequence}, excluded.sequence)`,
                updatedAt: sql`now()`,
            },
            target: [chatReadsTable.serverId, chatReadsTable.chatId, chatReadsTable.readerUserId],
        });
}
