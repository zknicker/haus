import { prepareLifecycleEvent } from '../chats/lifecycle-events.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { type ChannelActor, requireChannelActor } from './channel-actor.ts';
import { lockChannel } from './find-channel.ts';
import { insertChannelMembers } from './insert-channel-members.ts';

export async function addChannelMembers(
    tx: HausDatabase,
    input: {
        actor: ChannelActor;
        agentIds: readonly string[];
        chatId: string;
        serverId: string;
        userIds: readonly string[];
    }
) {
    await lockServerRow(tx, input.serverId);
    await requireChannelActor(tx, input);
    const chat = await lockChannel(tx, input);
    const added = await insertChannelMembers(tx, input);
    return { chat, events: added ? [prepareLifecycleEvent(input, 'updated')] : [] };
}
