import { decisionSchema, type MessageBody } from '@haus/api';
import { and, eq, inArray, or } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { decisionsTable } from '../postgres/schema.ts';

type DecisionReader = Pick<HausDatabase, 'select'>;

export type DecisionRow = typeof decisionsTable.$inferSelect;

export async function readDecisionBodiesForMessages(
    db: DecisionReader,
    serverId: string,
    messageIds: string[]
) {
    const bodies = new Map<string, MessageBody>();
    if (messageIds.length === 0) {
        return bodies;
    }
    const rows = await db
        .select()
        .from(decisionsTable)
        .where(
            and(
                eq(decisionsTable.serverId, serverId),
                or(
                    inArray(decisionsTable.messageId, messageIds),
                    inArray(decisionsTable.closeMessageId, messageIds)
                )
            )
        );
    const requested = new Set(messageIds);
    for (const row of rows) {
        if (requested.has(row.messageId)) {
            bodies.set(row.messageId, { decision: toDecision(row), kind: 'decision' });
        }
        if (row.closeMessageId && requested.has(row.closeMessageId)) {
            bodies.set(row.closeMessageId, {
                kind: 'decision-reply',
                reply: {
                    decisionId: row.id,
                    optionIndex: row.answerOptionIndex,
                    outcome: 'answered',
                },
            });
        }
    }
    return bodies;
}

export function toDecision(row: DecisionRow) {
    const base = {
        addresseeUserId: row.addresseeUserId,
        askerAgentId: row.askerAgentId,
        chatId: row.chatId,
        createdAt: row.createdAt.toISOString(),
        dueAt: row.dueAt?.toISOString() ?? null,
        evidence: row.evidence,
        id: row.id,
        messageId: row.messageId,
        options: row.options,
        question: row.question,
        recommendedIndex: row.recommendedIndex,
    };
    const closedAt = row.closedAt?.toISOString();
    if (row.status === 'open') {
        return decisionSchema.parse({ ...base, status: 'open' });
    }
    if (row.status === 'answered') {
        return decisionSchema.parse({
            ...base,
            answerMessageId: row.closeMessageId,
            answerOptionIndex: row.answerOptionIndex,
            closedAt,
            status: 'answered',
        });
    }
    if (row.status === 'withdrawn') {
        return decisionSchema.parse({ ...base, closedAt, status: 'withdrawn' });
    }
    return decisionSchema.parse({
        ...base,
        closeReason: row.closeReason,
        closedAt,
        status: 'closed',
    });
}
