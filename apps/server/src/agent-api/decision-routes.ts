import { agentDecisionCreateInputSchema, agentDecisionWithdrawInputSchema } from '@haus/api';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { publishCommittedAgentActivity } from '../agent-delivery/activity-events.ts';
import type { AgentDelivery } from '../agent-delivery/delivery.ts';
import { AttachmentAssociationError } from '../attachments/message-attachments.ts';
import { ChatArchivedError } from '../chats/chat-access.ts';
import { InvalidInlineReplyError } from '../chats/reply-context.ts';
import { AgentMessageContentTooLongError } from '../chats/send-agent-message-errors.ts';
import { DecisionIdempotencyConflictError } from '../decisions/create-decision-replay.ts';
import {
    createDecision,
    DecisionAddresseeNotFoundError,
    DecisionMediaError,
    DecisionTaskArchivedError,
} from '../decisions/create-decision.ts';
import { DecisionClosedError, DecisionNotFoundError } from '../decisions/decision-errors.ts';
import { DecisionAlreadyClosedError, withdrawDecision } from '../decisions/withdraw-decision.ts';
import { IssueInvariantError, IssueNotFoundError } from '../issues/issue-errors.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { publishRealtime } from '../realtime/topic.ts';
import type { ServerPostCommitWork } from '../server-post-commit-work.ts';
import { authorizeAgentRunner, sendAgentApiError, sendChatLaneRefusal } from './auth.ts';
import { AgentChatViewStaleError } from './chat-freshness-errors.ts';
import { AgentTargetError } from './resolve-target.ts';

export function registerAgentDecisionRoutes(
    app: FastifyInstance,
    options: {
        agentDelivery: AgentDelivery;
        db: HausDatabase;
        postCommitWork: ServerPostCommitWork;
    }
) {
    app.post('/api/agent/decisions', async (request, reply) => {
        const runner = await authorizeAgentRunner(options.db, request);
        if (!runner) {
            return sendAgentApiError(
                reply,
                401,
                'MISSING_TOKEN',
                'A valid runner credential is required.'
            );
        }
        const parsed = agentDecisionCreateInputSchema.safeParse(request.body);
        if (!parsed.success) {
            return sendAgentApiError(
                reply,
                400,
                'INVALID_ARG',
                parsed.error.issues[0]?.message ?? 'The Decision request was invalid.'
            );
        }
        try {
            const created = await createDecision(
                options.db,
                runner,
                parsed.data,
                options.agentDelivery
            );
            for (const activity of created.activities) {
                publishCommittedAgentActivity(activity);
            }
            for (const event of created.events) {
                publishRealtime(event);
            }
            await options.postCommitWork.wakeAgents(options.agentDelivery, created.wakes);
            return created.receipt;
        } catch (cause) {
            return sendDecisionFailure(reply, cause, parsed.data.target);
        }
    });

    app.post('/api/agent/decisions/withdraw', async (request, reply) => {
        const runner = await authorizeAgentRunner(options.db, request);
        if (!runner) {
            return sendAgentApiError(
                reply,
                401,
                'MISSING_TOKEN',
                'A valid runner credential is required.'
            );
        }
        const parsed = agentDecisionWithdrawInputSchema.safeParse(request.body);
        if (!parsed.success) {
            return sendAgentApiError(
                reply,
                400,
                'INVALID_ARG',
                'The withdraw request was invalid.'
            );
        }
        try {
            const withdrawn = await withdrawDecision(options.db, runner, parsed.data.messageId);
            publishRealtime(withdrawn.events);
            return withdrawn.receipt;
        } catch (cause) {
            return sendDecisionFailure(reply, cause, null);
        }
    });
}

function sendDecisionFailure(reply: FastifyReply, cause: unknown, target: string | null) {
    const laneRefusal = sendChatLaneRefusal(reply, cause);
    if (laneRefusal) {
        return laneRefusal;
    }
    if (
        cause instanceof IssueInvariantError ||
        cause instanceof IssueNotFoundError ||
        cause instanceof AgentMessageContentTooLongError ||
        cause instanceof AttachmentAssociationError ||
        cause instanceof DecisionMediaError ||
        cause instanceof InvalidInlineReplyError
    ) {
        return sendAgentApiError(reply, 400, 'INVALID_ARG', cause.message);
    }
    if (cause instanceof DecisionAddresseeNotFoundError) {
        return sendAgentApiError(reply, 404, 'DECISION_ADDRESSEE_NOT_FOUND', cause.message, {
            nextAction: 'Run haus server info --humans to see who can be addressed.',
        });
    }
    if (cause instanceof DecisionIdempotencyConflictError) {
        return sendAgentApiError(reply, 409, 'DECISION_IDEMPOTENCY_CONFLICT', cause.message);
    }
    if (cause instanceof AgentChatViewStaleError) {
        return sendAgentApiError(reply, cause.status, cause.code, cause.message, {
            nextAction: `Run haus message read --target "${target ?? ''}" before asking again.`,
        });
    }
    if (cause instanceof DecisionNotFoundError) {
        return sendAgentApiError(
            reply,
            404,
            'NOT_FOUND',
            'You asked no Decision with that message id.'
        );
    }
    if (cause instanceof DecisionAlreadyClosedError) {
        return sendAgentApiError(reply, 409, 'DECISION_CLOSED', cause.message, {
            nextAction: cause.nextAction,
        });
    }
    if (cause instanceof DecisionClosedError) {
        return sendAgentApiError(reply, 409, 'DECISION_CLOSED', cause.message);
    }
    if (cause instanceof AgentTargetError) {
        return sendAgentApiError(reply, 404, 'INVALID_TARGET', cause.message);
    }
    if (cause instanceof ChatArchivedError || cause instanceof DecisionTaskArchivedError) {
        return sendAgentApiError(reply, 409, 'TARGET_READ_ONLY', cause.message);
    }
    return sendAgentApiError(reply, 500, 'SERVER_5XX', 'The Server could not record the Decision.');
}
