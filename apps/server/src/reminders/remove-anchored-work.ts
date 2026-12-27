import { and, eq, inArray } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { remindersTable, triggersTable } from '../postgres/schema.ts';
import { prepareTaskLinkEvents, readReminderTaskIds } from '../tasks/task-reference-links.ts';
import { remindersAnchoredIn } from './anchored-reminders.ts';

export async function removeAnchoredWork(
    tx: HausDatabase,
    input: { chatIds: string[]; serverId: string }
) {
    const anchored = remindersAnchoredIn(tx, input);
    const reminders = await tx
        .select({ id: remindersTable.id })
        .from(remindersTable)
        .where(anchored);
    const events = await prepareTaskLinkEvents(tx, {
        serverId: input.serverId,
        taskIds: await readReminderTaskIds(tx, {
            reminderIds: reminders.map((reminder) => reminder.id),
            serverId: input.serverId,
        }),
    });
    await tx.delete(remindersTable).where(anchored);
    await tx
        .delete(triggersTable)
        .where(
            and(
                eq(triggersTable.serverId, input.serverId),
                inArray(triggersTable.anchorChatId, input.chatIds)
            )
        );
    return events;
}
