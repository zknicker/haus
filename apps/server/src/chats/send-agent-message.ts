import type {
    AgentActivityEvent,
    AgentSendReceipt,
    HausAgentMessage,
    MessageBodyKind,
    TaskDeliveryMode,
} from '@haus/api';
import { and, eq, sql } from 'drizzle-orm';
import type { AgentDelivery } from '../agent-delivery/delivery.ts';
import { enqueueMessageRecipients } from '../agent-delivery/enqueue-recipients.ts';
import { planAgentMessageRecipients } from '../agent-delivery/message-recipients.ts';
import { advanceAgentChatReadsSeen } from '../agent-reads/agent-chat-reads.ts';
import {
    associateMessageAttachments,
    attachmentMetadata,
    requireAgentMessageAttachments,
} from '../attachments/message-attachments.ts';
import { type AttributedMessageCause, insertMessageCause } from '../automations/message-cause.ts';
import { recordDriveCitations } from '../drive/citations.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { createOpaqueId } from '../postgres/opaque-id.ts';
import { agentsTable, chatMessagesTable, chatsTable } from '../postgres/schema.ts';
import type { PreparedRealtimeEvent } from '../realtime/topic.ts';
import { appendServerAgentActivity } from '../server-agents/agent-activity.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { canonicalizeAgentMessageContentForPersistence } from './canonicalize-agent-references.ts';
import { requireChatWritable } from './chat-access.ts';
import { requireAgentMessageInLane } from './chat-lane.ts';
import { mentionedUserIds } from './mentioned-user-ids.ts';
import { prepareMessageCreatedEvent } from './message-created-event.ts';
import {
    prepareMessageLinkEvents,
    recordMessageLinks,
    resolveMessageLinks,
} from './message-links.ts';
import { applyPostFollows } from './post-follows.ts';
import { readInlineReplyContext, resolveInlineReplyParent } from './reply-context.ts';
import { AgentMessageContentTooLongError } from './send-agent-message-errors.ts';
import {
    readExistingAgentMessage,
    replayAgentMessage,
    toAgentCliMessage,
} from './send-agent-message-replay.ts';
import type { TypedSendBody } from './send-message.ts';

const maxAgentMessageContentLength = 32_000;

type AgentTypedBody = Pick<TypedSendBody, 'record'> & { body: { kind: MessageBodyKind } };

export interface SendAgentMessageInput {
    agentId: string;
    attachmentIds: string[];
    /** The owner-checked Trigger or Reminder fire this answers, and how the Server learned it. */
    cause?: AttributedMessageCause;
    chatId: string;
    /** `--done`: this message completes the run's reply in the Chat (ADR 0035). */
    completesReply: boolean;
    content: string;
    /** How the message reaches a Task's own agent (`haus task send`); `steer` by default. */
    delivery?: TaskDeliveryMode;
    nonce: string;
    /** Optional direct parent of an inline reply; the Server derives its root. */
    replyToMessageId?: string;
    runId: string;
    serverId: string;
    /** The grammar target the Agent believes it answered; recorded for fidelity. */
    target: string;
}

export interface SendAgentMessageResult {
    activities: AgentActivityEvent[];
    events: PreparedRealtimeEvent[];
    /** Task agents whose live turn this send interrupts (`delivery: 'interrupt'`). */
    interrupts: Array<{ agentId: string; serverId: string }>;
    message: HausAgentMessage;
    receipt: AgentSendReceipt;
    wakes: Array<{ agentId: string; serverId: string }>;
}

/**
 * Writes one durable Agent-authored message into the Server-resolved target.
 * The runner credential fixes the author and Server; the Agent API resolves the
 * grammar target and access before calling here. Idempotency is `(chat, nonce)`.
 */
export async function sendAgentMessage(
    db: HausDatabase,
    input: SendAgentMessageInput,
    agentDelivery: AgentDelivery,
    typedBody: AgentTypedBody = { body: { kind: 'text' }, record: async () => undefined }
): Promise<SendAgentMessageResult> {
    return await db.transaction(async (tx) => {
        await lockServerRow(tx, input.serverId);
        await tx.execute(sql`
            select id from chats
            where server_id = ${input.serverId} and id = ${input.chatId}
            for update
        `);
        await requireChatWritable(tx, input);
        const replyParent = input.replyToMessageId
            ? await resolveInlineReplyParent(tx, {
                  chatId: input.chatId,
                  replyToMessageId: input.replyToMessageId,
                  serverId: input.serverId,
              })
            : null;
        const [agent] = await tx
            .select({
                description: agentsTable.description,
                displayName: agentsTable.displayName,
                handle: agentsTable.handle,
                sessionGeneration: agentsTable.sessionGeneration,
            })
            .from(agentsTable)
            .where(and(eq(agentsTable.serverId, input.serverId), eq(agentsTable.id, input.agentId)))
            .limit(1);
        if (!agent) {
            throw new Error('The Agent no longer exists.');
        }

        const existing = await readExistingAgentMessage(tx, input);
        const canonical =
            existing?.content === input.content
                ? input.content
                : await canonicalizeAgentMessageContentForPersistence(tx, {
                      content: input.content,
                      existingContent: existing?.content,
                      serverId: input.serverId,
                  });
        if (canonical.length > maxAgentMessageContentLength) {
            throw new AgentMessageContentTooLongError();
        }
        if (existing) {
            return await replayAgentMessage(
                tx,
                input,
                agent,
                existing,
                canonical,
                replyParent?.parent.id ?? null
            );
        }
        const linked = await resolveMessageLinks(tx, {
            author: { agentId: input.agentId, kind: 'agent' },
            content: canonical,
            serverId: input.serverId,
        });
        const { content } = linked;
        await requireAgentMessageInLane(tx, { ...input, content });
        const activities: AgentActivityEvent[] = [];
        const startedActivity = await appendServerAgentActivity(tx, {
            agentId: input.agentId,
            category: 'sending_message',
            phase: 'started',
            runId: input.runId,
            serverId: input.serverId,
        });
        if (startedActivity) {
            activities.push(startedActivity);
        }
        const attachments = await requireAgentMessageAttachments(tx, input.agentId, {
            attachmentIds: input.attachmentIds,
            chatId: input.chatId,
            serverId: input.serverId,
        });

        const [updatedChat] = await tx
            .update(chatsTable)
            .set({
                lastActivityAt: sql`now()`,
                lastMessageSequence: sql`${chatsTable.lastMessageSequence} + 1`,
            })
            .where(and(eq(chatsTable.serverId, input.serverId), eq(chatsTable.id, input.chatId)))
            .returning({ sequence: chatsTable.lastMessageSequence });
        if (!updatedChat) {
            throw new Error('Failed to allocate the Agent message sequence.');
        }

        const messageId = createOpaqueId('msg');
        const [message] = await tx
            .insert(chatMessagesTable)
            .values({
                authorAgentId: input.agentId,
                bodyKind: typedBody.body.kind,
                chatId: input.chatId,
                completesReply: input.completesReply,
                content,
                id: messageId,
                mentionedUserIds: mentionedUserIds(content),
                nonce: input.nonce,
                replyRootMessageId: replyParent?.root.id ?? messageId,
                replyToMessageId: replyParent?.parent.id ?? null,
                runId: input.runId,
                sequence: updatedChat.sequence,
                serverId: input.serverId,
                sessionGeneration: agent.sessionGeneration,
            })
            .returning();
        await typedBody.record(tx, message.id);
        await associateMessageAttachments(tx, attachments, message.id, input.chatId);
        await recordMessageLinks(tx, {
            ...linked,
            chatId: input.chatId,
            messageId,
            serverId: input.serverId,
        });
        await recordDriveCitations(tx, { content, messageId, serverId: input.serverId });
        // Own messages count as read; the position stops below the first message
        // from someone else the Agent was never shown (DMs and continueAnyway skip the hold).
        await advanceAgentChatReadsSeen(tx, {
            agentId: input.agentId,
            chatIds: [input.chatId],
            serverId: input.serverId,
        });
        if (input.cause) {
            await insertMessageCause(tx, {
                attribution: input.cause.attribution,
                cause: input.cause.fire,
                messageId: message.id,
                serverId: input.serverId,
            });
        }

        const [writtenChat] = await tx
            .select({ kind: chatsTable.kind, parentChatId: chatsTable.parentChatId })
            .from(chatsTable)
            .where(and(eq(chatsTable.serverId, input.serverId), eq(chatsTable.id, input.chatId)))
            .limit(1);
        if (!writtenChat) {
            throw new Error('The Agent message Chat disappeared mid-send.');
        }
        await applyPostFollows(
            tx,
            { ...writtenChat, chatId: input.chatId, serverId: input.serverId },
            {
                author: { agentId: input.agentId, kind: 'agent' },
                content,
                mentionedUserIds: message.mentionedUserIds,
            }
        );

        const recipients = await planAgentMessageRecipients(tx, {
            authorAgentId: input.agentId,
            chatId: input.chatId,
            content,
            messageId: message.id,
            serverId: input.serverId,
        });
        const interrupts = await enqueueMessageRecipients(tx, agentDelivery, {
            chatId: input.chatId,
            content,
            delivery: input.delivery ?? 'steer',
            messageId: message.id,
            recipients,
            sequence: message.sequence,
            serverId: input.serverId,
            source: `agent:${agent.handle}`,
        });

        const event = await prepareMessageCreatedEvent(
            tx,
            message,
            replyParent?.parent.authorUserId ?? null
        );

        const completedActivity = await appendServerAgentActivity(tx, {
            agentId: input.agentId,
            category: 'sending_message',
            phase: 'completed',
            runId: input.runId,
            serverId: input.serverId,
        });
        if (completedActivity) {
            activities.push(completedActivity);
        }

        return {
            activities,
            events: [
                event,
                ...(await prepareMessageLinkEvents(tx, { ...linked, serverId: input.serverId })),
            ],
            interrupts,
            message: toAgentCliMessage(message, {
                ...agent,
                agentId: input.agentId,
                attachments: attachmentMetadata(attachments),
                chatId: input.chatId,
                reply: await readInlineReplyContext(tx, input.serverId, message),
            }),
            receipt: {
                chatId: input.chatId,
                idempotent: false,
                messageId: message.id,
                sequence: message.sequence,
                target: input.target,
            },
            wakes: recipients.map(({ agentId }) => ({ agentId, serverId: input.serverId })),
        };
    });
}
