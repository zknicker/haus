import type { AddressedReason, AgentReasoningEffort } from '@haus/api';
import { and, eq, inArray, isNotNull, isNull, lte, ne, notInArray, or, sql } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { createOpaqueId } from '../postgres/opaque-id.ts';
import {
    agentDeliveryTable,
    agentInboxTable,
    agentsTable,
    chatMessagesTable,
    messageClaimsTable,
} from '../postgres/schema.ts';
import type { EnqueueInput } from './enqueue-input.ts';
import {
    bodilessInboxSources,
    concreteInboxSources,
    noticelessInboxSources,
} from './inbox-lanes.ts';
import { retireStaleRequeuedItems } from './retire-stale-requeued-items.ts';
import type { WakeState } from './wake-pause.ts';

export interface AgentDeliveryRow extends WakeState {
    acceptedAt: Date | null;
    activeRunChatId: string | null;
    activeRunComputerId: string | null;
    activeRunId: string | null;
    activeRunModelId: string | null;
    activeRunReasoningEffort: AgentReasoningEffort | null;
    activeRunRuntimeId: string | null;
    agentChainTurns: number;
    agentId: string;
    serverId: string;
    stopped: boolean;
}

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

export async function readAgentServerId(db: HausDatabase, agentId: string): Promise<string | null> {
    const [row] = await db
        .select({ serverId: agentsTable.serverId })
        .from(agentsTable)
        .where(eq(agentsTable.id, agentId))
        .limit(1);
    return row?.serverId ?? null;
}

export async function readDeliveryState(
    db: HausDatabase,
    agentId: string
): Promise<AgentDeliveryRow | null> {
    const [row] = await db
        .select()
        .from(agentDeliveryTable)
        .where(eq(agentDeliveryTable.agentId, agentId))
        .limit(1);
    return row ?? null;
}

export async function ensureDeliveryState(
    db: HausDatabase,
    input: { agentId: string; serverId: string }
): Promise<void> {
    await db
        .insert(agentDeliveryTable)
        .values({ agentId: input.agentId, serverId: input.serverId })
        .onConflictDoNothing({ target: agentDeliveryTable.agentId });
}

export async function setStopped(
    db: HausDatabase,
    input: { agentId: string; serverId: string; stopped: boolean }
): Promise<void> {
    await ensureDeliveryState(db, input);
    await db
        .update(agentDeliveryTable)
        .set({ stopped: input.stopped, updatedAt: new Date() })
        .where(eq(agentDeliveryTable.agentId, input.agentId));
}

export async function enqueueInboxItem(
    db: HausDatabase,
    input: Omit<EnqueueInput, 'sequence' | 'source'> & { source: string }
): Promise<void> {
    await db
        .insert(agentInboxTable)
        .values({ ...input, id: createOpaqueId('inb') })
        .onConflictDoNothing();
}

export async function countQueuedInboxItems(db: HausDatabase, agentId: string): Promise<number> {
    const [row] = await db
        .select({ total: sql<number>`count(*)::int` })
        .from(agentInboxTable)
        .where(queuedFor(agentId));
    return row?.total ?? 0;
}

export async function countQueuedMessageItems(db: HausDatabase, agentId: string): Promise<number> {
    const [row] = await db
        .select({ total: sql<number>`count(*)::int` })
        .from(agentInboxTable)
        .where(
            and(queuedFor(agentId), notInArray(agentInboxTable.source, [...bodilessInboxSources]))
        );
    return row?.total ?? 0;
}

export async function countQueuedNoticeItems(db: HausDatabase, agentId: string): Promise<number> {
    const [row] = await db
        .select({ total: sql<number>`count(*)::int` })
        .from(agentInboxTable)
        .where(and(queuedFor(agentId), noticeable()));
    return row?.total ?? 0;
}

export function noticeable() {
    return notInArray(agentInboxTable.source, [...noticelessInboxSources]);
}

export async function attachQueuedItemsToRun(
    db: HausDatabase,
    input: { agentId: string; itemIds: string[]; runId: string }
): Promise<void> {
    if (input.itemIds.length === 0) {
        return;
    }
    await db
        .update(agentInboxTable)
        .set({ runId: input.runId, state: 'accepted' })
        .where(and(queuedFor(input.agentId), inArray(agentInboxTable.id, input.itemIds)));
}

async function markInboxItemsAccepted(
    db: HausDatabase,
    input: { agentId: string; runId: string }
): Promise<void> {
    await db
        .update(agentInboxTable)
        .set({ acceptedAt: new Date() })
        .where(
            and(
                eq(agentInboxTable.agentId, input.agentId),
                eq(agentInboxTable.runId, input.runId),
                isNull(agentInboxTable.acceptedAt)
            )
        );
}

async function markConcreteItemsServed(
    db: HausDatabase,
    input: { agentId: string; runId: string }
): Promise<void> {
    await db
        .update(agentInboxTable)
        .set({ servedAt: new Date(), state: 'served' })
        .where(
            and(
                eq(agentInboxTable.agentId, input.agentId),
                eq(agentInboxTable.runId, input.runId),
                inArray(agentInboxTable.source, [...concreteInboxSources]),
                eq(agentInboxTable.state, 'accepted'),
                isNull(agentInboxTable.servedAt)
            )
        );
}

export async function markInboxItemsServed(
    db: HausDatabase,
    input: { agentId: string; itemIds: string[]; runId: string }
): Promise<void> {
    if (input.itemIds.length === 0) {
        return;
    }
    const now = new Date();
    await db
        .update(agentInboxTable)
        .set({
            acceptedAt: sql`coalesce(${agentInboxTable.acceptedAt}, ${now})`,
            servedAt: now,
            state: 'served',
        })
        .where(
            and(
                eq(agentInboxTable.agentId, input.agentId),
                eq(agentInboxTable.runId, input.runId),
                ne(agentInboxTable.state, 'seen'),
                inArray(agentInboxTable.id, input.itemIds)
            )
        );
}

export async function listInboxItemsForRun(
    db: HausDatabase,
    input: { agentId: string; runId: string }
): Promise<InboxItemRow[]> {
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

export async function listQueuedItems(
    db: HausDatabase,
    agentId: string,
    limit: number
): Promise<InboxItemRow[]> {
    return await db
        .select(inboxItemColumns)
        .from(agentInboxTable)
        .where(queuedFor(agentId))
        .orderBy(...inboxOrder())
        .limit(limit);
}

export async function listQueuedConcreteItems(
    db: HausDatabase,
    agentId: string,
    limit: number
): Promise<InboxItemRow[]> {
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
): Promise<InboxItemRow[]> {
    return await db
        .select(inboxItemColumns)
        .from(agentInboxTable)
        .where(and(queuedFor(input.agentId), eq(agentInboxTable.startNoticeRunId, input.runId)))
        .orderBy(...inboxOrder());
}

export async function listOfferedItemsForRun(
    db: HausDatabase,
    input: { agentId: string; runId: string }
): Promise<InboxItemRow[]> {
    return await db
        .select(inboxItemColumns)
        .from(agentInboxTable)
        .where(and(queuedFor(input.agentId), eq(agentInboxTable.noticeRunId, input.runId)))
        .orderBy(...inboxOrder());
}

export async function listInboxItemsByDedupeKeys(
    db: HausDatabase,
    input: { agentId: string; dedupeKeys: string[]; runId: string }
): Promise<InboxItemRow[]> {
    if (input.dedupeKeys.length === 0) {
        return [];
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
): Promise<string[]> {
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

export async function listQueuedMessageItems(
    db: HausDatabase,
    agentId: string,
    limit: number
): Promise<InboxItemRow[]> {
    return await db
        .select(inboxItemColumns)
        .from(agentInboxTable)
        .where(
            and(queuedFor(agentId), notInArray(agentInboxTable.source, [...bodilessInboxSources]))
        )
        .orderBy(...inboxOrder())
        .limit(limit);
}

export async function markInboxItemsNoticed(
    db: HausDatabase,
    input: { agentId: string; initial?: boolean; itemIds: string[]; runId: string }
): Promise<void> {
    if (input.itemIds.length === 0) {
        return;
    }
    await db
        .update(agentInboxTable)
        .set({
            noticeRunId: input.runId,
            ...(input.initial ? { startNoticeRunId: input.runId } : {}),
        })
        .where(and(queuedFor(input.agentId), inArray(agentInboxTable.id, input.itemIds)));
}

export async function releaseUnservedTypedItems(
    db: HausDatabase,
    input: { agentId: string; runId: string; serverId: string }
): Promise<void> {
    await db.execute(sql`
        update agent_inbox item
        set notice_run_id = null, start_notice_run_id = null
        where item.server_id = ${input.serverId}
          and item.agent_id = ${input.agentId}
          and item.state = 'queued'
          and item.run_id is null
          and item.served_at is null
          and item.notice_run_id = ${input.runId}
          and item.start_notice_run_id is distinct from ${input.runId}
          and not exists (
              select 1 from chat_messages message
              where message.server_id = item.server_id
                and message.id = item.dedupe_key
          )
    `);
}

export async function retireQueuedItemsByDedupeKeys(
    db: HausDatabase,
    input: { dedupeKeys: string[]; serverId: string }
): Promise<void> {
    if (input.dedupeKeys.length === 0) {
        return;
    }
    await db
        .delete(agentInboxTable)
        .where(
            and(
                eq(agentInboxTable.serverId, input.serverId),
                eq(agentInboxTable.state, 'queued'),
                isNull(agentInboxTable.runId),
                inArray(agentInboxTable.dedupeKey, input.dedupeKeys)
            )
        );
}

export async function clearInboxNotices(
    db: HausDatabase,
    input: { agentId: string; runId?: string }
): Promise<void> {
    await db
        .update(agentInboxTable)
        .set({ noticeRunId: null, startNoticeRunId: null })
        .where(
            and(
                queuedFor(input.agentId),
                input.runId ? eq(agentInboxTable.noticeRunId, input.runId) : undefined
            )
        );
}

export async function listUnnoticedQueuedItems(
    db: HausDatabase,
    agentId: string,
    limit: number
): Promise<InboxItemRow[]> {
    return await db
        .select(inboxItemColumns)
        .from(agentInboxTable)
        .where(and(queuedFor(agentId), isNull(agentInboxTable.noticeRunId)))
        .orderBy(...inboxOrder())
        .limit(limit);
}

export async function deleteQueuedOrdinaryItems(
    db: HausDatabase,
    input: { agentId: string; chatIds: string[]; serverId: string }
): Promise<void> {
    if (input.chatIds.length === 0) {
        return;
    }
    await db.delete(agentInboxTable).where(
        and(
            queuedFor(input.agentId),
            eq(agentInboxTable.serverId, input.serverId),
            inArray(agentInboxTable.chatId, input.chatIds),
            eq(agentInboxTable.mentioned, false),
            sql`exists (
                    select 1 from ${chatMessagesTable} message
                    where message.server_id = ${agentInboxTable.serverId}
                      and message.id = ${agentInboxTable.dedupeKey}
                )`,
            sql`not exists (
                    select 1 from ${messageClaimsTable} claim
                    where claim.server_id = ${agentInboxTable.serverId}
                      and claim.message_id = ${agentInboxTable.dedupeKey}
                      and claim.assignee_agent_id = ${agentInboxTable.agentId}
                )`
        )
    );
}

export async function beginActiveRun(
    db: HausDatabase,
    input: {
        agentId: string;
        chatId: string | null;
        computerId: string;
        modelId: string;
        reasoningEffort: AgentReasoningEffort;
        runId: string;
        runtimeId: string;
    }
): Promise<void> {
    await db
        .update(agentDeliveryTable)
        .set({
            acceptedAt: null,
            activeRunChatId: input.chatId,
            activeRunComputerId: input.computerId,
            activeRunId: input.runId,
            activeRunModelId: input.modelId,
            activeRunReasoningEffort: input.reasoningEffort,
            activeRunRuntimeId: input.runtimeId,
            dispatchedAt: new Date(),
            updatedAt: new Date(),
        })
        .where(eq(agentDeliveryTable.agentId, input.agentId));
}

export async function markAccepted(
    db: HausDatabase,
    input: { agentId: string; runId: string }
): Promise<void> {
    await db
        .update(agentDeliveryTable)
        .set({ acceptedAt: new Date(), updatedAt: new Date() })
        .where(
            and(
                eq(agentDeliveryTable.agentId, input.agentId),
                eq(agentDeliveryTable.activeRunId, input.runId),
                isNull(agentDeliveryTable.acceptedAt)
            )
        );
    await markInboxItemsAccepted(db, input);
    await markConcreteItemsServed(db, input);
}

export async function markDispatched(
    db: HausDatabase,
    input: { agentId: string; runId: string }
): Promise<void> {
    await db
        .update(agentDeliveryTable)
        .set({ dispatchedAt: new Date(), updatedAt: new Date() })
        .where(
            and(
                eq(agentDeliveryTable.agentId, input.agentId),
                eq(agentDeliveryTable.activeRunId, input.runId)
            )
        );
}

export async function clearActiveRun(db: HausDatabase, agentId: string): Promise<void> {
    await db
        .update(agentDeliveryTable)
        .set({
            acceptedAt: null,
            activeRunChatId: null,
            activeRunComputerId: null,
            activeRunId: null,
            activeRunModelId: null,
            activeRunReasoningEffort: null,
            activeRunRuntimeId: null,
            dispatchedAt: null,
            updatedAt: new Date(),
        })
        .where(eq(agentDeliveryTable.agentId, agentId));
}

export async function setAgentChainTurns(
    db: HausDatabase,
    input: { agentId: string; turns: number }
): Promise<void> {
    await db
        .update(agentDeliveryTable)
        .set({ agentChainTurns: input.turns, updatedAt: new Date() })
        .where(eq(agentDeliveryTable.agentId, input.agentId));
}

export async function markInboxItemsSeenForRun(
    db: HausDatabase,
    input: { agentId: string; runId: string }
): Promise<void> {
    await db
        .update(agentInboxTable)
        .set({
            servedAt: sql`coalesce(${agentInboxTable.servedAt}, ${new Date()})`,
            seenAt: new Date(),
            settledRunId: input.runId,
            state: 'seen',
        })
        .where(
            and(
                eq(agentInboxTable.agentId, input.agentId),
                eq(agentInboxTable.runId, input.runId),
                ne(agentInboxTable.state, 'seen')
            )
        );
}
export async function requeueInboxItemsForRun(
    db: HausDatabase,
    input: { agentId: string; runId: string }
): Promise<void> {
    await db
        .update(agentInboxTable)
        .set({ acceptedAt: null, runId: null, servedAt: null, state: 'queued' })
        .where(
            and(
                eq(agentInboxTable.agentId, input.agentId),
                eq(agentInboxTable.runId, input.runId),
                ne(agentInboxTable.state, 'seen')
            )
        );
    await retireStaleRequeuedItems(db, input.agentId);
}

export async function listDispatchCandidates(
    db: HausDatabase
): Promise<{ agentId: string; serverId: string }[]> {
    const now = new Date();
    const unacknowledged = await db
        .select({ agentId: agentDeliveryTable.agentId, serverId: agentDeliveryTable.serverId })
        .from(agentDeliveryTable)
        .innerJoin(
            agentsTable,
            and(
                eq(agentsTable.serverId, agentDeliveryTable.serverId),
                eq(agentsTable.id, agentDeliveryTable.agentId)
            )
        )
        .where(
            and(
                isNotNull(agentDeliveryTable.activeRunId),
                isNull(agentDeliveryTable.acceptedAt),
                isNull(agentsTable.retiredAt)
            )
        );
    const queued = await db
        .selectDistinct({
            agentId: agentDeliveryTable.agentId,
            serverId: agentDeliveryTable.serverId,
        })
        .from(agentInboxTable)
        .innerJoin(agentDeliveryTable, eq(agentDeliveryTable.agentId, agentInboxTable.agentId))
        .innerJoin(
            agentsTable,
            and(
                eq(agentsTable.serverId, agentDeliveryTable.serverId),
                eq(agentsTable.id, agentDeliveryTable.agentId)
            )
        )
        .where(
            and(
                isNull(agentInboxTable.runId),
                eq(agentInboxTable.state, 'queued'),
                isNull(agentDeliveryTable.activeRunId),
                eq(agentDeliveryTable.stopped, false),
                isNull(agentsTable.retiredAt),
                or(isNull(agentDeliveryTable.retryAfter), lte(agentDeliveryTable.retryAfter, now))
            )
        );

    const byAgent = new Map<string, { agentId: string; serverId: string }>();
    for (const row of [...unacknowledged, ...queued]) {
        byAgent.set(row.agentId, row);
    }
    return [...byAgent.values()];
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
        isNull(agentInboxTable.runId)
    );
}
