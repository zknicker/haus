import { TRIGGER_HISTORY_RETENTION_DAYS } from '@haus/api';
import { and, eq, isNotNull, lt, ne, notExists } from 'drizzle-orm';
import { type SweepTimers, startBootSweep } from '../boot-sweep.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    agentInboxTable,
    githubWebhookDeliveriesTable,
    triggerFiresTable,
    triggersTable,
} from '../postgres/schema.ts';
import type { TriggerClock } from './trigger-model.ts';

const sweepIntervalMs = 60 * 60 * 1000;
const retentionMs = TRIGGER_HISTORY_RETENTION_DAYS * 24 * 60 * 60 * 1000;
const dayMs = 24 * 60 * 60 * 1000;
const githubDeliveryRetentionMs = 7 * dayMs;

export async function deleteExpiredTriggerHistory(db: HausDatabase, now: Date) {
    await db
        .delete(agentInboxTable)
        .where(
            and(
                eq(agentInboxTable.source, 'insight'),
                eq(agentInboxTable.state, 'queued'),
                lt(agentInboxTable.createdAt, new Date(now.getTime() - dayMs))
            )
        );
    const expiredBefore = new Date(now.getTime() - retentionMs);
    const triggerAwake = db
        .select({ id: agentInboxTable.id })
        .from(agentInboxTable)
        .innerJoin(
            triggerFiresTable,
            and(
                eq(triggerFiresTable.serverId, agentInboxTable.serverId),
                eq(triggerFiresTable.id, agentInboxTable.dedupeKey),
                eq(triggerFiresTable.triggerId, triggersTable.id),
                eq(triggerFiresTable.serverId, triggersTable.serverId)
            )
        )
        .where(
            and(
                eq(agentInboxTable.source, 'trigger'),
                ne(agentInboxTable.state, 'seen'),
                eq(triggerFiresTable.serverId, triggersTable.serverId),
                eq(triggerFiresTable.triggerId, triggersTable.id)
            )
        );
    const deleted = await db
        .delete(triggersTable)
        .where(
            and(
                isNotNull(triggersTable.deletedAt),
                lt(triggersTable.deletedAt, expiredBefore),
                notExists(triggerAwake)
            )
        )
        .returning({ id: triggersTable.id });

    const fireAwake = db
        .select({ id: agentInboxTable.id })
        .from(agentInboxTable)
        .where(
            and(
                eq(agentInboxTable.serverId, triggerFiresTable.serverId),
                eq(agentInboxTable.dedupeKey, triggerFiresTable.id),
                eq(agentInboxTable.source, 'trigger'),
                ne(agentInboxTable.state, 'seen')
            )
        );
    await db
        .delete(triggerFiresTable)
        .where(and(lt(triggerFiresTable.receivedAt, expiredBefore), notExists(fireAwake)));
    await deleteExpiredGithubDeliveries(db, now);
    return deleted.map((row) => row.id);
}

export async function deleteExpiredGithubDeliveries(db: HausDatabase, now: Date) {
    await db
        .delete(githubWebhookDeliveriesTable)
        .where(
            lt(
                githubWebhookDeliveriesTable.receivedAt,
                new Date(now.getTime() - githubDeliveryRetentionMs)
            )
        );
}

export function startTriggerRetentionSweep(
    db: HausDatabase,
    clock: TriggerClock,
    timers?: SweepTimers
) {
    return startBootSweep({
        intervalMs: sweepIntervalMs,
        name: 'trigger history retention sweep',
        run: () => deleteExpiredTriggerHistory(db, clock.now()),
        timers,
    });
}
