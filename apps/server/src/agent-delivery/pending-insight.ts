import { and, eq, isNull, desc } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    agentInboxTable as inbox,
    triggerFiresTable as fires,
    triggersTable as triggers,
} from '../postgres/schema.ts';
import { grantsMatch, parseInsight } from '../triggers/background-insight.ts';
import { inboxItemColumns, type InboxItemRow } from './inbox-reads.ts';

export async function takeInsight(
    db: HausDatabase,
    agentId: string,
    runId: string,
    rows: InboxItemRow[]
) {
    const chatId = rows.find(
        (row) => row.source === 'human' && row.addressedReason === 'captain_chat'
    )?.chatId;
    if (!chatId) {
        return [];
    }
    const [item] = await db
        .select({
            id: inbox.id,
            payload: fires.payload,
            created: triggers.createdAt,
            serverId: inbox.serverId,
        })
        .from(inbox)
        .innerJoin(fires, eq(fires.id, inbox.dedupeKey))
        .innerJoin(triggers, eq(triggers.id, fires.triggerId))
        .where(
            and(
                eq(inbox.agentId, agentId),
                eq(inbox.chatId, chatId),
                eq(inbox.source, 'insight'),
                eq(inbox.state, 'queued'),
                isNull(inbox.runId),
                eq(triggers.status, 'armed'),
                isNull(triggers.deletedAt),
                eq(triggers.ownerAgentId, agentId),
                eq(triggers.anchorChatId, chatId)
            )
        )
        .orderBy(desc(inbox.createdAt))
        .limit(1);
    if (!item) {
        return [];
    }
    const batch = parseInsight(item.payload, new Date(), item.created);
    if (!batch || !(await grantsMatch(db, { agentId, serverId: item.serverId }, batch.binding))) {
        return [];
    }
    return await db
        .update(inbox)
        .set({ state: 'accepted', runId })
        .where(and(eq(inbox.id, item.id), eq(inbox.state, 'queued')))
        .returning(inboxItemColumns);
}

export async function visibleInsight(db: HausDatabase, row: InboxItemRow) {
    const [fire] = await db
        .select({
            payload: fires.payload,
            created: triggers.createdAt,
            agentId: triggers.ownerAgentId,
        })
        .from(fires)
        .innerJoin(triggers, eq(triggers.id, fires.triggerId))
        .where(
            and(
                eq(fires.id, row.dedupeKey),
                eq(fires.serverId, row.serverId),
                eq(triggers.anchorChatId, row.chatId ?? ''),
                eq(triggers.status, 'armed'),
                isNull(triggers.deletedAt)
            )
        );
    const batch = fire && parseInsight(fire.payload, new Date(), fire.created);
    if (
        batch &&
        (await grantsMatch(db, { agentId: fire.agentId, serverId: row.serverId }, batch.binding))
    ) {
        return row.content;
    }
    return 'This private lead expired or lost access. No action or reply is needed.';
}
