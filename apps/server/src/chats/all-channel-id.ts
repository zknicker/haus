import { and, eq } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { chatsTable } from '../postgres/schema.ts';

export async function requireAllChannelId(db: Pick<HausDatabase, 'select'>, serverId: string) {
    const [channel] = await db
        .select({ id: chatsTable.id })
        .from(chatsTable)
        .where(and(eq(chatsTable.serverId, serverId), eq(chatsTable.isAll, true)))
        .limit(1);
    if (!channel) {
        throw new Error(`Server ${serverId} has no #all channel.`);
    }
    return channel.id;
}
