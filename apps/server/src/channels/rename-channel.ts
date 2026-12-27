import { and, eq } from 'drizzle-orm';
import { prepareLifecycleEvent } from '../chats/lifecycle-events.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { chatsTable } from '../postgres/schema.ts';
import type { PreparedRealtimeEvent } from '../realtime/topic.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { type ChannelActor, requireChannelManager } from './channel-actor.ts';
import { ChannelNameTakenError } from './channel-errors.ts';
import { findChannelByName, lockChannel } from './find-channel.ts';

export async function renameChannel(
    tx: HausDatabase,
    input: { actor: ChannelActor; chatId: string; name: string; serverId: string }
) {
    await lockServerRow(tx, input.serverId);
    const chat = await lockChannel(tx, input);
    await requireChannelManager(tx, input);
    if (chat.name === input.name) {
        return { chat, events: [] as PreparedRealtimeEvent[] };
    }
    const holder = await findChannelByName(tx, input);
    if (holder && holder.id !== chat.id) {
        throw new ChannelNameTakenError(holder.name);
    }
    await tx
        .update(chatsTable)
        .set({ name: input.name })
        .where(and(eq(chatsTable.serverId, input.serverId), eq(chatsTable.id, input.chatId)));
    return {
        chat: { ...chat, name: input.name },
        events: [prepareLifecycleEvent(input, 'updated')],
    };
}
