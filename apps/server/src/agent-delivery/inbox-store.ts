import { and, eq, inArray, isNull, ne, sql } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { createOpaqueId } from '../postgres/opaque-id.ts';
import { agentInboxTable, chatMessagesTable, messageClaimsTable } from '../postgres/schema.ts';
import type { EnqueueInput } from './enqueue-input.ts';
import { concreteInboxSources } from './inbox-lanes.ts';
import { queuedFor } from './inbox-reads.ts';
import { retireStaleRequeuedItems } from './retire-stale-requeued-items.ts';

export async function enqueueInboxItem(
    db: HausDatabase,
    input: Omit<EnqueueInput, 'sequence' | 'source'> & { source: string }
) {
    await db
        .insert(agentInboxTable)
        .values({ ...input, id: createOpaqueId('inb') })
        .onConflictDoNothing();
}

export async function attachQueuedItemsToRun(
    db: HausDatabase,
    input: { agentId: string; itemIds: string[]; runId: string }
) {
    if (input.itemIds.length === 0) {
        return;
    }
    await db
        .update(agentInboxTable)
        .set({ runId: input.runId, state: 'accepted' })
        .where(and(queuedFor(input.agentId), inArray(agentInboxTable.id, input.itemIds)));
}

export async function markInboxItemsAccepted(
    db: HausDatabase,
    input: { agentId: string; runId: string }
) {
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

export async function markConcreteItemsServed(
    db: HausDatabase,
    input: { agentId: string; runId: string }
) {
    await db
        .update(agentInboxTable)
        .set({ servedAt: new Date(), state: 'served' })
        .where(
            and(
                eq(agentInboxTable.agentId, input.agentId),
                eq(agentInboxTable.runId, input.runId),
                inArray(agentInboxTable.source, [...concreteInboxSources, 'insight']),
                eq(agentInboxTable.state, 'accepted'),
                isNull(agentInboxTable.servedAt)
            )
        );
}

export async function markInboxItemsServed(
    db: HausDatabase,
    input: { agentId: string; itemIds: string[]; runId: string }
) {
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

export async function markInboxItemsNoticed(
    db: HausDatabase,
    input: { agentId: string; initial?: boolean; itemIds: string[]; runId: string }
) {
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
) {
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
) {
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
) {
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

export async function retireQueuedCrewFinishes(db: HausDatabase, agentId: string) {
    await db
        .update(agentInboxTable)
        .set({ state: 'seen', seenAt: new Date() })
        .where(and(queuedFor(agentId), eq(agentInboxTable.source, 'crew_finish')));
}

export async function deleteQueuedOrdinaryItems(
    db: HausDatabase,
    input: { agentId: string; chatIds: string[]; serverId: string }
) {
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

export async function markInboxItemsSeenForRun(
    db: HausDatabase,
    input: { agentId: string; runId: string }
) {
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
) {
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
