import { and, eq, sql } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { chatsTable } from '../postgres/schema.ts';
import { ChannelNameTakenError, ChannelNotFoundError } from './channel-errors.ts';

const channelColumns = {
    archivedAt: chatsTable.archivedAt,
    deletedAt: chatsTable.deletedAt,
    id: chatsTable.id,
    name: chatsTable.name,
};

export async function findChannelByName(
    db: Pick<HausDatabase, 'select'>,
    input: { name: string; serverId: string }
) {
    const [channel] = await db
        .select(channelColumns)
        .from(chatsTable)
        .where(
            and(
                eq(chatsTable.serverId, input.serverId),
                eq(chatsTable.kind, 'channel'),
                sql`lower(${chatsTable.name}) = lower(${input.name})`
            )
        )
        .limit(1);
    if (channel?.deletedAt) {
        throw new ChannelNameTakenError(input.name);
    }
    return channel ? toChannel(channel) : null;
}

export async function lockChannel(
    tx: Pick<HausDatabase, 'select'>,
    input: { chatId: string; serverId: string }
) {
    const [channel] = await tx
        .select(channelColumns)
        .from(chatsTable)
        .where(
            and(
                eq(chatsTable.serverId, input.serverId),
                eq(chatsTable.id, input.chatId),
                eq(chatsTable.kind, 'channel')
            )
        )
        .for('update');
    if (!channel || channel.deletedAt) {
        throw new ChannelNotFoundError();
    }
    return toChannel(channel);
}

function toChannel(channel: { archivedAt: Date | null; id: string; name: string | null }) {
    if (channel.name === null) {
        throw new Error(`Channel ${channel.id} has no name.`);
    }
    return { archivedAt: channel.archivedAt, id: channel.id, name: channel.name };
}
