import type { DecisionAnswer, DecisionAnswerInput } from '@haus/api';
import { and, eq, sql } from 'drizzle-orm';
import type { AgentDelivery } from '../agent-delivery/delivery.ts';
import { sendChatMessage } from '../chats/send-message.ts';
import { prepareIssueUpdatedEvent } from '../issues/issue-events.ts';
import { readIssue } from '../issues/issue-read.ts';
import { clearIssueWaitForDecision } from '../issues/issue-waits.ts';
import type { MessageRouter } from '../message-routing/jev.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { decisionsTable, issueWaitsTable } from '../postgres/schema.ts';
import { requireServerMembership } from '../servers/server-access.ts';
import type { HausUser } from '../users/haus-user.ts';
import { DecisionClosedError, DecisionNotFoundError } from './decision-errors.ts';
import { prepareDecisionEvent } from './decision-events.ts';
import type { DecisionRow } from './decision-shape.ts';

export class DecisionAnswerDeniedError extends Error {
    constructor() {
        super('Only the person this Decision asks can answer it.');
        this.name = 'DecisionAnswerDeniedError';
    }
}

export class InvalidDecisionAnswerError extends Error {
    constructor() {
        super('That option is not one of this Decision’s options.');
        this.name = 'InvalidDecisionAnswerError';
    }
}

export async function answerDecision(
    db: HausDatabase,
    member: HausUser | null,
    input: DecisionAnswerInput,
    agentDelivery: AgentDelivery,
    messageRouter?: MessageRouter
) {
    await requireServerMembership(db, member, input.serverId);
    const decision = await readDecision(db, input.serverId, input.decisionId);
    const [wait] = await db
        .select({ issueId: issueWaitsTable.issueId })
        .from(issueWaitsTable)
        .where(
            and(
                eq(issueWaitsTable.serverId, input.serverId),
                eq(issueWaitsTable.decisionId, decision.id)
            )
        )
        .limit(1);
    requireAnswerable(decision, member?.id, input.answer);
    const optionIndex = input.answer.kind === 'option' ? input.answer.optionIndex : null;
    const result = await sendChatMessage(
        db,
        member,
        {
            attachmentIds: [],
            chatId: decision.chatId,
            content: answerContent(decision, input.answer),
            delivery: 'steer',
            nonce: input.nonce,
            replyToMessageId: decision.messageId,
            serverId: input.serverId,
        },
        agentDelivery,
        messageRouter,
        {
            body: {
                kind: 'decision-reply',
                reply: { decisionId: decision.id, optionIndex, outcome: 'answered' },
            },
            record: async (tx, messageId) => {
                const current = await readDecision(tx, input.serverId, input.decisionId);
                requireAnswerable(current, member?.id, input.answer);
                if (current.chatId !== decision.chatId) {
                    throw new DecisionNotFoundError();
                }
                if (current.status !== 'open') {
                    throw new DecisionClosedError();
                }
                await closeAnswered(tx, current, { messageId, optionIndex });
            },
        }
    );
    if (result.receipt.idempotent) {
        return result;
    }
    const events = [...result.events, prepareDecisionEvent(decision, 'closed')];
    if (wait) {
        events.push(prepareIssueUpdatedEvent(await readIssue(db, input.serverId, wait.issueId)));
    }
    return { ...result, events };
}

async function closeAnswered(
    tx: HausDatabase,
    decision: DecisionRow,
    answer: { messageId: string; optionIndex: number | null }
) {
    const closed = await tx
        .update(decisionsTable)
        .set({
            answerOptionIndex: answer.optionIndex,
            closedAt: sql`now()`,
            closeMessageId: answer.messageId,
            status: 'answered',
        })
        .where(
            and(
                eq(decisionsTable.serverId, decision.serverId),
                eq(decisionsTable.id, decision.id),
                eq(decisionsTable.status, 'open')
            )
        )
        .returning({ id: decisionsTable.id });
    if (closed.length === 0) {
        throw new DecisionClosedError();
    }
    await clearIssueWaitForDecision(tx, {
        decisionId: decision.id,
        serverId: decision.serverId,
    });
}

function requireAnswerable(
    decision: DecisionRow,
    memberId: string | undefined,
    answer: DecisionAnswer
) {
    if (decision.addresseeUserId !== memberId) {
        throw new DecisionAnswerDeniedError();
    }
    if (answer.kind === 'option' && answer.optionIndex >= decision.options.length) {
        throw new InvalidDecisionAnswerError();
    }
}

function answerContent(decision: DecisionRow, answer: DecisionAnswer) {
    if (answer.kind === 'text') {
        return answer.text;
    }
    const label = decision.options[answer.optionIndex];
    if (label === undefined) {
        throw new InvalidDecisionAnswerError();
    }
    return label;
}

async function readDecision(db: Pick<HausDatabase, 'select'>, serverId: string, id: string) {
    const [decision] = await db
        .select()
        .from(decisionsTable)
        .where(and(eq(decisionsTable.serverId, serverId), eq(decisionsTable.id, id)))
        .limit(1);
    if (!decision) {
        throw new DecisionNotFoundError();
    }
    return decision;
}
