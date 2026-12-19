import { and, eq, inArray, sql } from 'drizzle-orm';
import { clearIssueWaitForDecision } from '../issues/issue-waits.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { decisionsTable } from '../postgres/schema.ts';
import { prepareDecisionEvent } from './decision-events.ts';

export type DecisionAutoClose =
    | { addresseeUserId: string; reason: 'addressee_left' }
    | { askerAgentId: string; reason: 'asker_retired' }
    | { chatIds: string[]; reason: 'source_closed' };

export async function closeOpenDecisions(
    tx: Pick<HausDatabase, 'delete' | 'insert' | 'select' | 'update'>,
    serverId: string,
    filter: DecisionAutoClose
) {
    if (filter.reason === 'source_closed' && filter.chatIds.length === 0) {
        return [];
    }
    const closed = await tx
        .update(decisionsTable)
        .set({ closedAt: sql`now()`, closeReason: filter.reason, status: 'closed' })
        .where(
            and(
                eq(decisionsTable.serverId, serverId),
                eq(decisionsTable.status, 'open'),
                scope(filter)
            )
        )
        .returning({
            addresseeUserId: decisionsTable.addresseeUserId,
            chatId: decisionsTable.chatId,
            id: decisionsTable.id,
            messageId: decisionsTable.messageId,
            serverId: decisionsTable.serverId,
        });
    const updates = [];
    for (const decision of closed) {
        const events = await clearIssueWaitForDecision(tx, {
            decisionId: decision.id,
            serverId: decision.serverId,
        });
        updates.push(...events);
    }
    return [...closed.map((decision) => prepareDecisionEvent(decision, 'closed')), ...updates];
}

function scope(filter: DecisionAutoClose) {
    if (filter.reason === 'addressee_left') {
        return eq(decisionsTable.addresseeUserId, filter.addresseeUserId);
    }
    if (filter.reason === 'asker_retired') {
        return eq(decisionsTable.askerAgentId, filter.askerAgentId);
    }
    return inArray(decisionsTable.chatId, filter.chatIds);
}
