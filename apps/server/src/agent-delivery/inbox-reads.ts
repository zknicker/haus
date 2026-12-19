import type { AddressedReason } from '@haus/api';
import { and, eq, inArray, isNull, ne, notInArray, or, sql } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentInboxTable, chatMessagesTable } from '../postgres/schema.ts';
import {
    bodilessInboxSources,
    concreteInboxSources,
    noticelessInboxSources,
} from './inbox-lanes.ts';

export interface InboxItemRow {
    addressedReason: AddressedReason | null;
    chatId: string | null;
    content: string;
    createdAt: Date;
    dedupeKey: string;
    id: string;
    mentioned: boolean;
    noticeRunId: string | null;
    serverId: string;
    source: string;
    taskFollowReactivated: boolean;
}

export const inboxItemColumns = {
    addressedReason: agentInboxTable.addressedReason,
    chatId: agentInboxTable.chatId,
    content: agentInboxTable.content,
    createdAt: agentInboxTable.createdAt,
    dedupeKey: agentInboxTable.dedupeKey,
    id: agentInboxTable.id,
    mentioned: agentInboxTable.mentioned,
    noticeRunId: agentInboxTable.noticeRunId,
    serverId: agentInboxTable.serverId,
    source: agentInboxTable.source,
    taskFollowReactivated: agentInboxTable.taskFollowReactivated,
} as const;

export async function countQueuedInboxItems(db: HausDatabase, agentId: string) {
    const [row] = await db
        .select({ total: sql<number>`count(*)::int` })
        .from(agentInboxTable)
        .where(queuedFor(agentId));
    return row?.total ?? 0;
}

export async function countQueuedMessageItems(db: HausDatabase, agentId: string) {
    const [row] = await db
        .select({ total: sql<number>`count(*)::int` })
        .from(agentInboxTable)
        .where(
            and(queuedFor(agentId), notInArray(agentInboxTable.source, [...bodilessInboxSources]))
        );
    return row?.total ?? 0;
}

export async function countQueuedNoticeItems(db: HausDatabase, agentId: string) {
    const [row] = await db
        .select({ total: sql<number>`count(*)::int` })
        .from(agentInboxTable)
        .where(and(queuedFor(agentId), noticeable()));
    return row?.total ?? 0;
}

export function noticeable() {
    return notInArray(agentInboxTable.source, [...noticelessInboxSources]);
}

export async function listInboxItemsForRun(
    db: HausDatabase,
    input: { agentId: string; runId: string }
) {
    return await db
        .select(inboxItemColumns)
        .from(agentInboxTable)
        .where(
            and(
                eq(agentInboxTable.agentId, input.agentId),
                eq(agentInboxTable.runId, input.runId),
                ne(agentInboxTable.state, 'seen')
            )
        )
        .orderBy(...inboxOrder());
}

export async function listQueuedItems(db: HausDatabase, agentId: string, limit: number) {
    return await db
        .select(inboxItemColumns)
        .from(agentInboxTable)
        .where(queuedFor(agentId))
        .orderBy(...inboxOrder())
        .limit(limit);
}

export async function listQueuedConcreteItems(db: HausDatabase, agentId: string, limit: number) {
    return await db
        .select(inboxItemColumns)
        .from(agentInboxTable)
        .where(and(queuedFor(agentId), inArray(agentInboxTable.source, [...concreteInboxSources])))
        .orderBy(...inboxOrder())
        .limit(limit);
}

export async function listNoticedItemsForRun(
    db: HausDatabase,
    input: { agentId: string; runId: string }
) {
    return await db
        .select(inboxItemColumns)
        .from(agentInboxTable)
        .where(and(queuedFor(input.agentId), eq(agentInboxTable.startNoticeRunId, input.runId)))
        .orderBy(...inboxOrder());
}

export async function listOfferedItemsForRun(
    db: HausDatabase,
    input: { agentId: string; runId: string }
) {
    return await db
        .select(inboxItemColumns)
        .from(agentInboxTable)
        .where(and(queuedFor(input.agentId), eq(agentInboxTable.noticeRunId, input.runId)))
        .orderBy(...inboxOrder());
}

export async function listInboxItemsByDedupeKeys(
    db: HausDatabase,
    input: { agentId: string; dedupeKeys: string[]; runId: string }
) {
    if (input.dedupeKeys.length === 0) {
        return [] satisfies InboxItemRow[];
    }
    return await db
        .select(inboxItemColumns)
        .from(agentInboxTable)
        .where(
            and(
                eq(agentInboxTable.agentId, input.agentId),
                inArray(agentInboxTable.dedupeKey, input.dedupeKeys),
                or(
                    and(isNull(agentInboxTable.runId), eq(agentInboxTable.state, 'queued')),
                    eq(agentInboxTable.runId, input.runId)
                )
            )
        );
}

export async function listUnservedTaskFollowReactivationIds(
    db: HausDatabase,
    input: { agentId: string; dedupeKeys: string[]; runId: string }
) {
    if (input.dedupeKeys.length === 0) {
        return [];
    }
    const rows = await db
        .select({ dedupeKey: agentInboxTable.dedupeKey })
        .from(agentInboxTable)
        .where(
            and(
                eq(agentInboxTable.agentId, input.agentId),
                inArray(agentInboxTable.dedupeKey, input.dedupeKeys),
                eq(agentInboxTable.taskFollowReactivated, true),
                isNull(agentInboxTable.servedAt),
                or(
                    and(isNull(agentInboxTable.runId), eq(agentInboxTable.state, 'queued')),
                    eq(agentInboxTable.runId, input.runId)
                )
            )
        );
    return rows.map((row) => row.dedupeKey);
}

export async function listQueuedMessageItems(db: HausDatabase, agentId: string, limit: number) {
    return await db
        .select(inboxItemColumns)
        .from(agentInboxTable)
        .where(
            and(queuedFor(agentId), notInArray(agentInboxTable.source, [...bodilessInboxSources]))
        )
        .orderBy(...inboxOrder())
        .limit(limit);
}

export async function listUnnoticedQueuedItems(db: HausDatabase, agentId: string, limit: number) {
    return await db
        .select(inboxItemColumns)
        .from(agentInboxTable)
        .where(and(queuedFor(agentId), isNull(agentInboxTable.noticeRunId)))
        .orderBy(...inboxOrder())
        .limit(limit);
}

export function inboxOrder() {
    return [
        agentInboxTable.createdAt,
        sql`coalesce((
            select message.sequence
            from ${chatMessagesTable} message
            where message.server_id = ${agentInboxTable.serverId}
              and message.id = ${agentInboxTable.dedupeKey}
        ), 2147483647)`,
        agentInboxTable.id,
    ] as const;
}

export function queuedFor(agentId: string) {
    return and(
        eq(agentInboxTable.agentId, agentId),
        eq(agentInboxTable.state, 'queued'),
        ne(agentInboxTable.source, 'insight'),
        isNull(agentInboxTable.runId)
    );
}
