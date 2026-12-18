import {
    type AgentDecisionCreateInput,
    type AgentDecisionCreateReceipt,
    formatUserReferenceTarget,
} from '@haus/api';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { assertFreshAgentView } from '../agent-api/chat-freshness.ts';
import { resolveAgentSendTarget } from '../agent-api/resolve-send-target.ts';
import { AgentTargetError } from '../agent-api/resolve-target.ts';
import type { AgentDelivery } from '../agent-delivery/delivery.ts';
import { requireAgentMessageAttachments } from '../attachments/message-attachments.ts';
import { findChatAccess, requireChatWritable } from '../chats/chat-access.ts';
import { sendAgentMessage } from '../chats/send-agent-message.ts';
import type { ResolvedRunner } from '../computers/runner-credentials.ts';
import { recordAgentIssueWait } from '../issues/agent-issue-wait.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { createOpaqueId } from '../postgres/opaque-id.ts';
import {
    chatsTable,
    decisionsTable,
    serverMembershipsTable,
    tasksTable,
} from '../postgres/schema.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { readDecisionReplay } from './create-decision-replay.ts';
import { prepareDecisionEvent } from './decision-events.ts';
import { toDecision } from './decision-shape.ts';

export class DecisionAddresseeNotFoundError extends Error {
    constructor(handle: string, target: string) {
        super(`@${handle} is not a person who can read ${target}.`);
        this.name = 'DecisionAddresseeNotFoundError';
    }
}

export class DecisionTaskArchivedError extends Error {
    constructor() {
        super('This Task is archived. A Decision cannot open in it.');
        this.name = 'DecisionTaskArchivedError';
    }
}

export class DecisionMediaError extends Error {
    constructor() {
        super('Decision media must be images.');
        this.name = 'DecisionMediaError';
    }
}

export async function createDecision(
    db: HausDatabase,
    runner: ResolvedRunner,
    input: AgentDecisionCreateInput,
    agentDelivery: AgentDelivery
) {
    return await db.transaction(async (tx) => {
        await lockServerRow(tx, runner.serverId);
        const chatId = await resolveAgentSendTarget(tx, runner, input.target);
        await requireDecisionSource(tx, runner.serverId, chatId);
        await requireChatWritable(tx, { chatId, serverId: runner.serverId });

        const replay = await readDecisionReplay(tx, runner, chatId, input);
        if (replay) {
            return { activities: [], events: [], receipt: replay, wakes: [] };
        }

        await assertFreshAgentView(tx, runner, chatId);
        const addressee = await resolveAddressee(tx, runner.serverId, chatId, input);
        const media = await requireAgentMessageAttachments(tx, runner.agentId, {
            attachmentIds: input.attachmentIds,
            chatId,
            serverId: runner.serverId,
        });
        if (media.some((attachment) => !attachment.mediaType.startsWith('image/'))) {
            throw new DecisionMediaError();
        }

        const decisionId = createOpaqueId('dcs');
        const createdAt = new Date();
        const dueAt = input.dueAt ? new Date(input.dueAt) : null;
        const sent = await sendAgentMessage(
            tx,
            {
                agentId: runner.agentId,
                attachmentIds: input.attachmentIds,
                chatId,
                completesReply: false,
                content: composeDecisionContent(input, addressee),
                nonce: input.nonce,
                ...(input.replyToMessageId ? { replyToMessageId: input.replyToMessageId } : {}),
                runId: runner.runId,
                serverId: runner.serverId,
                target: input.target,
            },
            agentDelivery,
            {
                body: { kind: 'decision' },
                record: async (writer, messageId) => {
                    await writer.insert(decisionsTable).values({
                        addresseeUserId: addressee.userId,
                        askerAgentId: runner.agentId,
                        chatId,
                        createdAt,
                        dueAt,
                        evidence: input.evidence,
                        id: decisionId,
                        messageId,
                        options: input.options,
                        question: input.question,
                        recommendedIndex: input.recommendedIndex,
                        requestedIssueCode: input.issueCode,
                        requestedReviewAt: input.nextCheckAt ? new Date(input.nextCheckAt) : null,
                        serverId: runner.serverId,
                    });
                },
            }
        );

        const [row] = await tx
            .select()
            .from(decisionsTable)
            .where(
                and(eq(decisionsTable.serverId, runner.serverId), eq(decisionsTable.id, decisionId))
            )
            .limit(1);
        if (!row) {
            throw new Error('The Decision could not be projected after creation.');
        }
        const wait = input.issueCode
            ? await recordAgentIssueWait(tx, runner, {
                  code: input.issueCode,
                  reason: 'a decision',
                  decisionId,
                  nextCheckAt:
                      input.nextCheckAt ??
                      new Date(createdAt.getTime() + 24 * 60 * 60 * 1000).toISOString(),
              })
            : null;
        const decision = toDecision(row);
        const receipt: AgentDecisionCreateReceipt = {
            addresseeHandle: addressee.handle,
            chatId,
            decision,
            idempotent: false,
            messageId: sent.receipt.messageId,
            sequence: sent.receipt.sequence,
            target: input.target,
        };
        return {
            activities: sent.activities,
            events: [...sent.events, prepareDecisionEvent(row, 'opened'), ...(wait?.events ?? [])],
            receipt,
            wakes: sent.wakes,
        };
    });
}

function composeDecisionContent(
    input: Pick<AgentDecisionCreateInput, 'evidence' | 'options' | 'question' | 'recommendedIndex'>,
    addressee: { handle: string; userId: string }
) {
    const mention = `[@${addressee.handle}](${formatUserReferenceTarget(addressee.userId)})`;
    const options = input.options.map(
        (option, index) =>
            `${index + 1}. ${option}${index === input.recommendedIndex ? ' (recommended)' : ''}`
    );
    return [`${mention} **${input.question}**`, input.evidence, options.join('\n')].join('\n\n');
}

async function requireDecisionSource(db: HausDatabase, serverId: string, chatId: string) {
    const [chat] = await db
        .select({ kind: chatsTable.kind, taskArchivedAt: tasksTable.archivedAt })
        .from(chatsTable)
        .leftJoin(
            tasksTable,
            and(eq(tasksTable.serverId, chatsTable.serverId), eq(tasksTable.chatId, chatsTable.id))
        )
        .where(and(eq(chatsTable.serverId, serverId), eq(chatsTable.id, chatId)))
        .limit(1);
    if (!chat || chat.kind === 'dm') {
        throw new AgentTargetError('A Decision goes in a Channel, a Captain chat, or a Task.');
    }
    if (chat.taskArchivedAt) {
        throw new DecisionTaskArchivedError();
    }
}

async function resolveAddressee(
    db: HausDatabase,
    serverId: string,
    chatId: string,
    input: Pick<AgentDecisionCreateInput, 'addresseeHandle' | 'target'>
) {
    const [member] = await db
        .select({ handle: serverMembershipsTable.handle, userId: serverMembershipsTable.userId })
        .from(serverMembershipsTable)
        .where(
            and(
                eq(serverMembershipsTable.serverId, serverId),
                sql`lower(${serverMembershipsTable.handle}) = lower(${input.addresseeHandle})`,
                isNull(serverMembershipsTable.revokedAt)
            )
        )
        .limit(1);
    if (!(member?.handle && (await findChatAccess(db, member.userId, { chatId, serverId })))) {
        throw new DecisionAddresseeNotFoundError(input.addresseeHandle, input.target);
    }
    return { handle: member.handle, userId: member.userId };
}
