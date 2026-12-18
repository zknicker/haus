import type { AgentDecisionCreateInput, AgentDecisionCreateReceipt } from '@haus/api';
import { and, eq } from 'drizzle-orm';
import { readMessageAttachments } from '../attachments/message-attachments.ts';
import { resolveInlineReplyParent } from '../chats/reply-context.ts';
import type { ResolvedRunner } from '../computers/runner-credentials.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { chatMessagesTable, decisionsTable, serverMembershipsTable } from '../postgres/schema.ts';
import { toDecision } from './decision-shape.ts';

export class DecisionIdempotencyConflictError extends Error {
    constructor() {
        super('That nonce already belongs to a different message or Decision.');
        this.name = 'DecisionIdempotencyConflictError';
    }
}

function sameIssueRequest(
    decision: typeof decisionsTable.$inferSelect,
    input: AgentDecisionCreateInput
) {
    return (
        decision.requestedIssueCode === (input.issueCode ?? null) &&
        (decision.requestedReviewAt?.getTime() ?? null) ===
            (input.nextCheckAt ? Date.parse(input.nextCheckAt) : null)
    );
}

export async function readDecisionReplay(
    db: HausDatabase,
    runner: ResolvedRunner,
    chatId: string,
    input: AgentDecisionCreateInput
) {
    const [message] = await db
        .select({
            authorAgentId: chatMessagesTable.authorAgentId,
            id: chatMessagesTable.id,
            replyToMessageId: chatMessagesTable.replyToMessageId,
            sequence: chatMessagesTable.sequence,
        })
        .from(chatMessagesTable)
        .where(
            and(
                eq(chatMessagesTable.serverId, runner.serverId),
                eq(chatMessagesTable.chatId, chatId),
                eq(chatMessagesTable.nonce, input.nonce)
            )
        )
        .limit(1);
    if (!message) {
        return null;
    }
    const [row] = await db
        .select({ decision: decisionsTable, handle: serverMembershipsTable.handle })
        .from(decisionsTable)
        .innerJoin(
            serverMembershipsTable,
            and(
                eq(serverMembershipsTable.serverId, decisionsTable.serverId),
                eq(serverMembershipsTable.userId, decisionsTable.addresseeUserId)
            )
        )
        .where(
            and(
                eq(decisionsTable.serverId, runner.serverId),
                eq(decisionsTable.messageId, message.id)
            )
        )
        .limit(1);
    const attachments =
        (await readMessageAttachments(db, runner.serverId, [message.id])).get(message.id) ?? [];
    const replyParentId = input.replyToMessageId
        ? (
              await resolveInlineReplyParent(db, {
                  chatId,
                  replyToMessageId: input.replyToMessageId,
                  serverId: runner.serverId,
              })
          ).parent.id
        : null;
    if (
        !row?.handle ||
        message.authorAgentId !== runner.agentId ||
        row.handle.toLowerCase() !== input.addresseeHandle.toLowerCase() ||
        !sameIssueRequest(row.decision, input) ||
        row.decision.question !== input.question ||
        row.decision.evidence !== input.evidence ||
        row.decision.options.join('\0') !== input.options.join('\0') ||
        row.decision.recommendedIndex !== input.recommendedIndex ||
        (row.decision.dueAt?.getTime() ?? null) !==
            (input.dueAt ? new Date(input.dueAt).getTime() : null) ||
        attachments.map(({ id }) => id).join('\0') !== input.attachmentIds.join('\0') ||
        (message.replyToMessageId ?? null) !== replyParentId
    ) {
        throw new DecisionIdempotencyConflictError();
    }
    return {
        addresseeHandle: row.handle,
        chatId,
        decision: toDecision(row.decision),
        idempotent: true,
        messageId: message.id,
        sequence: message.sequence,
        target: input.target,
    } satisfies AgentDecisionCreateReceipt;
}
