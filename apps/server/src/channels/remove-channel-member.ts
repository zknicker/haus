import { and, eq } from 'drizzle-orm';
import { deleteQueuedOrdinaryItems } from '../agent-delivery/inbox-store.ts';
import { prepareLifecycleEvent } from '../chats/lifecycle-events.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { channelMembersTable } from '../postgres/schema.ts';
import type { PreparedRealtimeEvent } from '../realtime/topic.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { type ChannelActor, requireChannelActor } from './channel-actor.ts';
import { ChannelDeniedError } from './channel-errors.ts';
import { refuseMemberWithWork } from './channel-member-work.ts';
import { type ChannelMember, channelMemberRow, isChannelMember } from './channel-members.ts';
import { lockChannel } from './find-channel.ts';

export async function removeChannelMember(
    tx: HausDatabase,
    input: ChannelMember & { actor: ChannelActor; chatId: string; serverId: string }
) {
    const { actor, chatId, serverId } = input;
    await lockServerRow(tx, serverId);
    await requireChannelActor(tx, input);
    if (actor.kind === 'agent' && !('agentId' in input && input.agentId === actor.agentId)) {
        throw new ChannelDeniedError('Only a person can remove someone else from a channel.');
    }
    const chat = await lockChannel(tx, input);
    if (!(await isChannelMember(tx, input))) {
        return { chat, events: [] as PreparedRealtimeEvent[] };
    }
    if ('agentId' in input) {
        await refuseMemberWithWork(tx, { agentId: input.agentId, chat, serverId });
        await deleteQueuedOrdinaryItems(tx, {
            agentId: input.agentId,
            chatIds: [chatId],
            serverId,
        });
    }
    await tx.delete(channelMembersTable).where(channelMemberRow(input));
    return { chat, events: [prepareLifecycleEvent(input, 'updated')] };
}

export async function removeCaptainFromChannels(
    tx: HausDatabase,
    input: { agentId: string; serverId: string }
) {
    const left = await tx
        .delete(channelMembersTable)
        .where(
            and(
                eq(channelMembersTable.serverId, input.serverId),
                eq(channelMembersTable.agentId, input.agentId)
            )
        )
        .returning({ chatId: channelMembersTable.chatId });
    return left.map(({ chatId }) =>
        prepareLifecycleEvent({ chatId, serverId: input.serverId }, 'updated')
    );
}
