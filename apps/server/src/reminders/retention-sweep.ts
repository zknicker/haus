import { REMINDER_HISTORY_RETENTION_DAYS } from '@haus/api';
import { and, eq, inArray, lt, notExists } from 'drizzle-orm';
import { type BootSweep, type SweepTimers, startBootSweep } from '../boot-sweep.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    reminderAgentAttentionTable,
    reminderFiresTable,
    remindersTable,
    taskReminderLinksTable,
} from '../postgres/schema.ts';
import { publishRealtime } from '../realtime/topic.ts';
import { prepareTaskLinkEvents } from '../tasks/task-reference-links.ts';
import type { ReminderClock } from './reminder-model.ts';

const sweepIntervalMs = 60 * 60 * 1000;
const retentionMs = REMINDER_HISTORY_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export async function deleteExpiredReminderHistory(db: HausDatabase, now: Date): Promise<string[]> {
    const settledBefore = new Date(now.getTime() - retentionMs);
    const reminderAwake = db
        .select({ fireId: reminderAgentAttentionTable.fireId })
        .from(reminderAgentAttentionTable)
        .where(
            and(
                eq(reminderAgentAttentionTable.serverId, remindersTable.serverId),
                eq(reminderAgentAttentionTable.reminderId, remindersTable.id)
            )
        );
    const expired = and(
        inArray(remindersTable.status, ['canceled', 'fired']),
        lt(remindersTable.updatedAt, settledBefore),
        notExists(reminderAwake)
    );
    const linked = await db
        .select({
            serverId: taskReminderLinksTable.serverId,
            taskId: taskReminderLinksTable.taskId,
        })
        .from(taskReminderLinksTable)
        .innerJoin(
            remindersTable,
            and(
                eq(remindersTable.serverId, taskReminderLinksTable.serverId),
                eq(remindersTable.id, taskReminderLinksTable.reminderId)
            )
        )
        .where(expired);
    const deleted = await db
        .delete(remindersTable)
        .where(expired)
        .returning({ id: remindersTable.id });
    for (const serverId of new Set(linked.map((link) => link.serverId))) {
        const taskIds = linked.filter((link) => link.serverId === serverId).map((l) => l.taskId);
        publishRealtime(await prepareTaskLinkEvents(db, { serverId, taskIds }));
    }
    const fireAwake = db
        .select({ fireId: reminderAgentAttentionTable.fireId })
        .from(reminderAgentAttentionTable)
        .where(
            and(
                eq(reminderAgentAttentionTable.serverId, reminderFiresTable.serverId),
                eq(reminderAgentAttentionTable.fireId, reminderFiresTable.id)
            )
        );
    await db
        .delete(reminderFiresTable)
        .where(and(lt(reminderFiresTable.firedAt, settledBefore), notExists(fireAwake)));
    return deleted.map((row) => row.id);
}

export function startReminderRetentionSweep(
    db: HausDatabase,
    clock: ReminderClock,
    timers?: SweepTimers
): BootSweep {
    return startBootSweep({
        intervalMs: sweepIntervalMs,
        name: 'reminder history retention sweep',
        run: () => deleteExpiredReminderHistory(db, clock.now()),
        timers,
    });
}
