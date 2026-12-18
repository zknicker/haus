import type { AgentCommand, AgentIssueWakeNotice } from '@haus/api';
import { and, inArray, notLike } from 'drizzle-orm';
import { idlePickupPrefix } from '../issues/idle-issue-pickup.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentInboxTable } from '../postgres/schema.ts';
import { chatIdsOf, maxDrainRows, noticeWindow } from './drain-selection.ts';
import { buildInboxItems } from './inbox-items.ts';
import { isNoticelessInboxSource } from './inbox-lanes.ts';
import { readQueueDeliveryIds } from './queue-delivery.ts';
import * as store from './store.ts';
import { readUnreadElsewhere } from './unread-elsewhere.ts';

export async function planBusyNotice(
    tx: HausDatabase,
    input: { agentId: string; runId: string; serverId: string }
) {
    const { agentId, serverId } = input;
    const queued = await readQueueDeliveryIds(tx, agentId);
    const listed = (row: store.InboxItemRow) =>
        !isNoticelessInboxSource(row.source) && !queued.has(row.id);
    const unnoticed = (await store.listUnnoticedQueuedItems(tx, agentId, maxDrainRows)).filter(
        listed
    );
    const issues = await readBatchedNotice(tx, agentId, ['issue_assignment', 'issue_event']);
    const crew = await readBatchedNotice(tx, agentId, ['crew_finish']);
    if (unnoticed.length === 0 && !issues?.fresh && !crew?.fresh) {
        return null;
    }
    const pending = noticeWindow(
        (await store.listQueuedItems(tx, agentId, 1000)).filter(listed),
        unnoticed
    );
    return {
        agentId,
        ...(crew ? { crewFinishes: crew.notice } : {}),
        inbox: await buildInboxItems(tx, pending),
        runId: input.runId,
        ...(issues ? { issueItems: issues.notice } : {}),
        totalPending: await store.countQueuedNoticeItems(tx, agentId),
        type: 'notice',
        unreadElsewhere: await readUnreadElsewhere(tx, {
            agentId,
            drainedItemIds: [],
            representedChatIds: chatIdsOf(pending),
            serverId,
        }),
    } satisfies AgentCommand | null;
}

async function readBatchedNotice(tx: HausDatabase, agentId: string, sources: readonly string[]) {
    const rows = await tx
        .select({
            dedupeKey: agentInboxTable.dedupeKey,
            noticeRunId: agentInboxTable.noticeRunId,
        })
        .from(agentInboxTable)
        .where(
            and(
                store.queuedFor(agentId),
                inArray(agentInboxTable.source, [...sources]),
                notLike(agentInboxTable.dedupeKey, `${idlePickupPrefix}%`)
            )
        )
        .orderBy(...store.inboxOrder());
    if (rows.length === 0) {
        return null;
    }
    const fresh = rows.filter((row) => row.noticeRunId === null);
    const named = [...fresh, ...rows.filter((row) => row.noticeRunId !== null)];
    return {
        fresh: fresh.length > 0,
        notice: {
            ids: named.slice(0, maxDrainRows).map((row) => row.dedupeKey),
            total: rows.length,
        },
    } satisfies { fresh: boolean; notice: AgentIssueWakeNotice } | null;
}
