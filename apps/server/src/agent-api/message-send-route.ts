import { agentSendInputSchema } from '@haus/api';
import type { FastifyInstance } from 'fastify';
import { publishCommittedAgentActivity } from '../agent-delivery/activity-events.ts';
import {
    announceRunEngagements,
    endChatEngagement,
} from '../agent-delivery/chat-engagement-events.ts';
import { publishAgentLifecycle } from '../agent-delivery/lifecycle.ts';
import { isActiveRun } from '../agent-delivery/run-end.ts';
import { AttachmentAssociationError } from '../attachments/message-attachments.ts';
import { resolveAgentMessageCause } from '../automations/infer-message-cause.ts';
import { MessageCauseError } from '../automations/message-cause.ts';
import { ChatArchivedError } from '../chats/chat-access.ts';
import { stripProviderReferenceMarkers } from '../chats/provider-reference-markers.ts';
import { InvalidInlineReplyError } from '../chats/reply-context.ts';
import {
    AgentMessageContentTooLongError,
    AgentSendConflictError,
} from '../chats/send-agent-message-errors.ts';
import { sendAgentMessage } from '../chats/send-agent-message.ts';
import { readFailedImageGenerations } from '../image-generation/linked-image-generations.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { publishRealtime } from '../realtime/topic.ts';
import type { ServerPostCommitWork } from '../server-post-commit-work.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { archiveAnsweredCrew } from '../tasks/archive-answered-crew.ts';
import { announceTaskSessions, type TaskSessionWire } from '../tasks/task-session.ts';
import { authorizeAgentRunner, sendAgentApiError, sendChatLaneRefusal } from './auth.ts';
import { resolveAgentSendTarget } from './resolve-send-target.ts';
import { AgentTargetError } from './resolve-target.ts';
import { AgentSendModeError, clearAgentDraft, prepareAgentSend } from './send-hold.ts';

export function registerAgentMessageSendRoute(
    app: FastifyInstance,
    options: {
        db: HausDatabase;
        agentDelivery: import('../agent-delivery/delivery.ts').AgentDelivery;
        postCommitWork: ServerPostCommitWork;
        taskSessions: TaskSessionWire;
    }
) {
    app.post('/api/agent/messages/send', async (request, reply) => {
        const runner = await authorizeAgentRunner(options.db, request);
        if (!runner) {
            return sendAgentApiError(
                reply,
                401,
                'MISSING_TOKEN',
                'A valid runner credential is required.'
            );
        }

        const parsed = agentSendInputSchema.safeParse(request.body);
        if (!parsed.success) {
            return sendAgentApiError(
                reply,
                400,
                'INVALID_ARG',
                'The message send request was invalid.'
            );
        }
        const content = parsed.data.content;
        const input = {
            ...parsed.data,
            content:
                content === undefined
                    ? undefined
                    : stripProviderReferenceMarkers(content).trimEnd(),
        };

        try {
            const committed = await options.db.transaction(async (tx) => {
                await lockServerRow(tx, runner.serverId);
                const chatId = await resolveAgentSendTarget(tx, runner, input.target);
                const cause = await resolveAgentMessageCause(tx, {
                    ...runner,
                    cause: input.cause,
                    chatId,
                });
                const prepared = await prepareAgentSend(tx, runner, chatId, input);
                if (prepared.kind === 'held') {
                    return { kind: 'held' as const, response: prepared.response };
                }
                const result = await sendAgentMessage(
                    tx,
                    {
                        agentId: runner.agentId,
                        attachmentIds: prepared.outgoing.attachmentIds,
                        ...(cause ? { cause } : {}),
                        chatId,
                        completesReply: input.done,
                        content: prepared.outgoing.content,
                        nonce: input.nonce,
                        progress: input.spoken && (await isActiveRun(tx, runner)),
                        ...(prepared.outgoing.replyToMessageId
                            ? { replyToMessageId: prepared.outgoing.replyToMessageId }
                            : {}),
                        runId: runner.runId,
                        serverId: runner.serverId,
                        spoken: input.spoken,
                        target: input.target,
                    },
                    options.agentDelivery
                );
                if (!input.spoken) {
                    await clearAgentDraft(tx, runner, chatId);
                }
                const archive =
                    input.done && prepared.outgoing.replyToMessageId && !result.receipt.idempotent
                        ? await archiveAnsweredCrew(tx, options.agentDelivery, {
                              ...runner,
                              chatId,
                              messageId: result.receipt.messageId,
                          })
                        : null;
                return { archive, chatId, kind: 'sent' as const, result };
            });
            if (committed.kind === 'held') {
                void options.postCommitWork.run('chat.engagement.announce', () =>
                    announceRunEngagements(options.db, runner)
                );
                return committed.response;
            }
            const { archive, chatId, result } = committed;
            if (archive) {
                publishRealtime(archive.events);
                announceTaskSessions(options.taskSessions, archive.sessions);
            }
            if (input.done) {
                endChatEngagement(runner, chatId);
            }
            for (const activity of result.activities) {
                publishCommittedAgentActivity(activity);
            }
            publishAgentLifecycle({
                agentId: runner.agentId,
                chatId,
                compositionId: input.compositionId ?? runner.runId,
                phase: 'sending',
                runId: runner.runId,
                serverId: runner.serverId,
                text: result.message.content,
            });
            publishAgentLifecycle({
                agentId: runner.agentId,
                chatId,
                phase: 'working',
                runId: runner.runId,
                serverId: runner.serverId,
            });
            for (const event of result.events) {
                publishRealtime(event);
            }
            await options.postCommitWork.wakeAgents(options.agentDelivery, result.wakes);
            const failedImageGenerations = await readFailedImageGenerations(
                options.db,
                runner.serverId,
                result.message.id
            );
            return {
                ...(failedImageGenerations.length > 0 ? { failedImageGenerations } : {}),
                message: result.message,
                recentUnread: [],
                state: 'sent' as const,
            };
        } catch (cause) {
            return sendAgentMessageError(reply, cause);
        }
    });
}

function sendAgentMessageError(reply: import('fastify').FastifyReply, cause: unknown) {
    const laneRefusal = sendChatLaneRefusal(reply, cause);
    if (laneRefusal) {
        return laneRefusal;
    }
    if (
        cause instanceof AgentMessageContentTooLongError ||
        cause instanceof AttachmentAssociationError ||
        cause instanceof MessageCauseError ||
        cause instanceof InvalidInlineReplyError
    ) {
        return sendAgentApiError(reply, 400, 'INVALID_ARG', cause.message);
    }
    if (cause instanceof AgentSendConflictError) {
        return sendAgentApiError(reply, 409, 'SEND_FAILED', cause.message);
    }
    if (cause instanceof AgentSendModeError) {
        return sendAgentApiError(reply, cause.status, cause.code, cause.message);
    }
    if (cause instanceof AgentTargetError) {
        return sendAgentApiError(reply, 404, 'INVALID_TARGET', cause.message);
    }
    if (cause instanceof ChatArchivedError) {
        return sendAgentApiError(reply, 409, 'TARGET_READ_ONLY', cause.message);
    }
    return sendAgentApiError(reply, 500, 'SERVER_5XX', 'The Server could not record the message.');
}
