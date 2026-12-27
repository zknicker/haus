import { prepareLifecycleEvent } from '../chats/lifecycle-events.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { createOpaqueId } from '../postgres/opaque-id.ts';
import { chatsTable } from '../postgres/schema.ts';
import type { PreparedRealtimeEvent } from '../realtime/topic.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { type ChannelActor, requireChannelActor } from './channel-actor.ts';
import { findChannelByName } from './find-channel.ts';
import { insertChannelMembers } from './insert-channel-members.ts';

export async function createChannel(
    tx: HausDatabase,
    input: {
        actor: ChannelActor;
        agentIds: readonly string[];
        name: string;
        serverId: string;
        userIds: readonly string[];
    }
) {
    const { actor, name, serverId } = input;
    await lockServerRow(tx, serverId);
    await requireChannelActor(tx, input);
    const existing = await findChannelByName(tx, input);
    if (existing) {
        return { chat: existing, created: false, events: [] as PreparedRealtimeEvent[] };
    }
    const chatId = createOpaqueId('cht');
    await tx.insert(chatsTable).values({ id: chatId, kind: 'channel', name, serverId });
    await insertChannelMembers(tx, {
        agentIds: actor.kind === 'agent' ? [actor.agentId, ...input.agentIds] : input.agentIds,
        chatId,
        serverId,
        userIds: actor.kind === 'user' ? [actor.userId, ...input.userIds] : input.userIds,
    });
    return {
        chat: { archivedAt: null, id: chatId, name },
        created: true,
        events: [prepareLifecycleEvent({ chatId, serverId }, 'created')],
    };
}
