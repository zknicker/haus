import { and, eq, isNotNull } from 'drizzle-orm';
import { prepareLifecycleEvent } from '../chats/lifecycle-events.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { chatsTable } from '../postgres/schema.ts';
import type { PreparedRealtimeEvent } from '../realtime/topic.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { type ChannelActor, requireChannelManager } from './channel-actor.ts';
import { lockChannel } from './find-channel.ts';

interface ArchiveInput {
    actor: ChannelActor;
    chatId: string;
    serverId: string;
}

export async function archiveChannel(tx: HausDatabase, input: ArchiveInput) {
    const { actor } = input;
    await lockServerRow(tx, input.serverId);
    const chat = await lockChannel(tx, input);
    await requireChannelManager(tx, input);
    if (chat.archivedAt) {
        return { chat, events: [] as PreparedRealtimeEvent[] };
    }
    const archivedAt = new Date();
    await tx
        .update(chatsTable)
        .set({
            archivedAt,
            archivedByAgentId: actor.kind === 'agent' ? actor.agentId : null,
            archivedByUserId: actor.kind === 'user' ? actor.userId : null,
        })
        .where(and(eq(chatsTable.serverId, input.serverId), eq(chatsTable.id, input.chatId)));
    return { chat: { ...chat, archivedAt }, events: [prepareLifecycleEvent(input, 'archived')] };
}

export async function unarchiveChannel(tx: HausDatabase, input: ArchiveInput) {
    await lockServerRow(tx, input.serverId);
    const chat = await lockChannel(tx, input);
    await requireChannelManager(tx, input);
    return { chat: { ...chat, archivedAt: null }, events: await reopenChannel(tx, input) };
}

export async function reopenChannel(
    tx: Pick<HausDatabase, 'update'>,
    input: { chatId: string; serverId: string }
) {
    const reopened = await tx
        .update(chatsTable)
        .set({ archivedAt: null, archivedByAgentId: null, archivedByUserId: null })
        .where(
            and(
                eq(chatsTable.serverId, input.serverId),
                eq(chatsTable.id, input.chatId),
                eq(chatsTable.kind, 'channel'),
                isNotNull(chatsTable.archivedAt)
            )
        )
        .returning({ id: chatsTable.id });
    return reopened.map(() => prepareLifecycleEvent(input, 'unarchived'));
}
