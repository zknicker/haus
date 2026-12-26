import { and, asc, eq, isNull, notInArray } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    agentsTable,
    messageClaimsTable,
    remindersTable,
    triggersTable,
} from '../postgres/schema.ts';
import { ChannelMemberHasWorkError } from './channel-errors.ts';

export async function refuseMemberWithWork(
    db: Pick<HausDatabase, 'select'>,
    input: { agentId: string; chat: { id: string; name: string }; serverId: string }
) {
    const { agentId, chat, serverId } = input;
    const reminders = await db
        .select({ title: remindersTable.title })
        .from(remindersTable)
        .where(
            and(
                eq(remindersTable.serverId, serverId),
                eq(remindersTable.ownerAgentId, agentId),
                eq(remindersTable.anchorChatId, chat.id),
                eq(remindersTable.status, 'scheduled')
            )
        )
        .orderBy(asc(remindersTable.createdAt), asc(remindersTable.id));
    const triggers = await db
        .select({ title: triggersTable.title })
        .from(triggersTable)
        .where(
            and(
                eq(triggersTable.serverId, serverId),
                eq(triggersTable.ownerAgentId, agentId),
                eq(triggersTable.anchorChatId, chat.id),
                eq(triggersTable.status, 'armed'),
                isNull(triggersTable.deletedAt)
            )
        )
        .orderBy(asc(triggersTable.createdAt), asc(triggersTable.id));
    const claims = await db
        .select({ number: messageClaimsTable.number })
        .from(messageClaimsTable)
        .where(
            and(
                eq(messageClaimsTable.serverId, serverId),
                eq(messageClaimsTable.assigneeAgentId, agentId),
                eq(messageClaimsTable.chatId, chat.id),
                notInArray(messageClaimsTable.status, ['done', 'closed'])
            )
        )
        .orderBy(asc(messageClaimsTable.number));
    const work = [
        ...reminders.map(({ title }) => `reminder “${title}”`),
        ...triggers.map(({ title }) => `trigger “${title}”`),
        ...claims.map(({ number }) => `Claim #${number}`),
    ];
    if (work.length === 0) {
        return;
    }
    const [agent] = await db
        .select({ handle: agentsTable.handle })
        .from(agentsTable)
        .where(and(eq(agentsTable.serverId, serverId), eq(agentsTable.id, agentId)))
        .limit(1);
    if (!agent) {
        throw new Error(`Captain ${agentId} disappeared while leaving a channel.`);
    }
    throw new ChannelMemberHasWorkError({ channel: chat.name, handle: agent.handle, work });
}
