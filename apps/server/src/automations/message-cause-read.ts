import { automationSnippetMaxChars, type MessageCause, type MessageCauseLive } from '@haus/api';
import { and, count, eq, inArray, max } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    messageCausesTable,
    reminderFiresTable,
    remindersTable,
    triggerFiresTable,
    triggersTable,
} from '../postgres/schema.ts';

type TriggerCauseRow = Awaited<ReturnType<typeof readTriggerCauseRows>>[number];
type ReminderCauseRow = Awaited<ReturnType<typeof readReminderCauseRows>>[number];

interface ReminderFireStats {
    fireCount: number;
    lastFiredAt: Date | null;
}

interface CauseScope {
    messageIds: string[];
    serverId: string;
}

const causeSnapshot = {
    attribution: messageCausesTable.attribution,
    description: messageCausesTable.description,
    firedAt: messageCausesTable.firedAt,
    messageId: messageCausesTable.messageId,
    ownerAgentId: messageCausesTable.ownerAgentId,
    summary: messageCausesTable.summary,
    title: messageCausesTable.title,
};

export async function readMessageCauses(db: HausDatabase, serverId: string, messageIds: string[]) {
    const causes = new Map<string, MessageCause>();
    if (messageIds.length === 0) {
        return causes;
    }
    const scope = { messageIds, serverId };
    const [triggerRows, reminderRows] = await Promise.all([
        readTriggerCauseRows(db, scope),
        readReminderCauseRows(db, scope),
    ]);
    const fireStats = await readReminderFireStats(
        db,
        serverId,
        reminderRows.map((row) => row.reminderId).filter((id): id is string => id !== null)
    );
    for (const row of triggerRows) {
        const cause = triggerCause(row);
        if (cause) {
            causes.set(row.messageId, cause);
        }
    }
    for (const row of reminderRows) {
        const cause = reminderCause(
            row,
            row.reminderId ? fireStats.get(row.reminderId) : undefined
        );
        if (cause) {
            causes.set(row.messageId, cause);
        }
    }
    return causes;
}

function causeWhere(scope: CauseScope, kind: 'reminder_fire' | 'trigger_fire') {
    return and(
        eq(messageCausesTable.serverId, scope.serverId),
        inArray(messageCausesTable.messageId, scope.messageIds),
        eq(messageCausesTable.kind, kind)
    );
}

async function readTriggerCauseRows(db: HausDatabase, scope: CauseScope) {
    return await db
        .select({
            ...causeSnapshot,
            automationId: messageCausesTable.triggerId,
            deletedAt: triggersTable.deletedAt,
            fireCount: triggersTable.fireCount,
            fireId: messageCausesTable.triggerFireId,
            firePresent: triggerFiresTable.id,
            instruction: triggersTable.instruction,
            lastFiredAt: triggersTable.lastFiredAt,
            status: triggersTable.status,
        })
        .from(messageCausesTable)
        .leftJoin(
            triggersTable,
            and(
                eq(triggersTable.serverId, messageCausesTable.serverId),
                eq(triggersTable.id, messageCausesTable.triggerId)
            )
        )
        .leftJoin(
            triggerFiresTable,
            and(
                eq(triggerFiresTable.serverId, messageCausesTable.serverId),
                eq(triggerFiresTable.id, messageCausesTable.triggerFireId)
            )
        )
        .where(causeWhere(scope, 'trigger_fire'));
}

async function readReminderCauseRows(db: HausDatabase, scope: CauseScope) {
    return await db
        .select({
            ...causeSnapshot,
            automationId: messageCausesTable.reminderId,
            fireId: messageCausesTable.reminderFireId,
            firePresent: reminderFiresTable.id,
            reminderId: remindersTable.id,
            script: remindersTable.script,
            status: remindersTable.status,
        })
        .from(messageCausesTable)
        .leftJoin(
            remindersTable,
            and(
                eq(remindersTable.serverId, messageCausesTable.serverId),
                eq(remindersTable.id, messageCausesTable.reminderId)
            )
        )
        .leftJoin(
            reminderFiresTable,
            and(
                eq(reminderFiresTable.serverId, messageCausesTable.serverId),
                eq(reminderFiresTable.id, messageCausesTable.reminderFireId)
            )
        )
        .where(causeWhere(scope, 'reminder_fire'));
}

function triggerCause(row: TriggerCauseRow) {
    if (!(row.automationId && row.fireId)) {
        return null;
    }
    const live: MessageCauseLive | null =
        row.firePresent && row.status && !row.deletedAt
            ? {
                  fireCount: Math.max(row.fireCount ?? 1, 1),
                  instruction: snippet(row.instruction),
                  lastFiredAt: row.lastFiredAt?.toISOString() ?? null,
                  status: row.status,
              }
            : null;
    const cause: MessageCause = {
        attribution: row.attribution,
        automationId: row.automationId,
        description: row.description,
        firedAt: row.firedAt.toISOString(),
        fireId: row.fireId,
        kind: 'trigger',
        live,
        ownerAgentId: row.ownerAgentId,
        summary: row.summary,
        title: row.title,
    };
    return cause;
}

function reminderCause(row: ReminderCauseRow, stats: ReminderFireStats | undefined) {
    if (!(row.automationId && row.fireId)) {
        return null;
    }
    const live: MessageCauseLive | null =
        row.firePresent && row.status
            ? {
                  fireCount: Math.max(stats?.fireCount ?? 1, 1),
                  instruction: snippet(row.script),
                  lastFiredAt: stats?.lastFiredAt?.toISOString() ?? null,
                  status: row.status,
              }
            : null;
    const cause: MessageCause = {
        attribution: row.attribution,
        automationId: row.automationId,
        description: row.description,
        firedAt: row.firedAt.toISOString(),
        fireId: row.fireId,
        kind: 'reminder',
        live,
        ownerAgentId: row.ownerAgentId,
        summary: row.summary,
        title: row.title,
    };
    return cause;
}

async function readReminderFireStats(db: HausDatabase, serverId: string, reminderIds: string[]) {
    const stats = new Map<string, ReminderFireStats>();
    if (reminderIds.length === 0) {
        return stats;
    }
    const rows = await db
        .select({
            lastFiredAt: max(reminderFiresTable.firedAt),
            reminderId: reminderFiresTable.reminderId,
            total: count(),
        })
        .from(reminderFiresTable)
        .where(
            and(
                eq(reminderFiresTable.serverId, serverId),
                inArray(reminderFiresTable.reminderId, reminderIds)
            )
        )
        .groupBy(reminderFiresTable.reminderId);
    for (const row of rows) {
        stats.set(row.reminderId, { fireCount: row.total, lastFiredAt: row.lastFiredAt ?? null });
    }
    return stats;
}

function snippet(value: string | null) {
    if (!value) {
        return null;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed.slice(0, automationSnippetMaxChars) : null;
}
