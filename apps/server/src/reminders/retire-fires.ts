import { and, eq } from 'drizzle-orm';
import { retireQueuedItemsByDedupeKeys } from '../agent-delivery/store.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { reminderFiresTable } from '../postgres/schema.ts';

export async function retireQueuedReminderFires(
    db: HausDatabase,
    serverId: string,
    reminderId: string
): Promise<void> {
    const fires = await db
        .select({ id: reminderFiresTable.id })
        .from(reminderFiresTable)
        .where(
            and(
                eq(reminderFiresTable.serverId, serverId),
                eq(reminderFiresTable.reminderId, reminderId)
            )
        );
    await retireQueuedItemsByDedupeKeys(db, {
        dedupeKeys: fires.map((fire) => fire.id),
        serverId,
    });
}
