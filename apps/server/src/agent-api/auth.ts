import { AGENT_IDEMPOTENCY_KEY_REUSED } from '@haus/api';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { ChatArchivedError } from '../chats/chat-access.ts';
import { ChatLaneRefusalError } from '../chats/chat-lane-errors.ts';
import { resolveRunnerCredential } from '../computers/runner-credentials.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { AgentClaimError, AgentClaimNonceReusedError } from './claim-error.ts';
import { AgentTargetError } from './resolve-target.ts';

export async function authorizeAgentRunner(db: HausDatabase, request: FastifyRequest) {
    const header = request.headers.authorization;
    const value = Array.isArray(header) ? header[0] : header;
    const token = typeof value === 'string' && value.startsWith('Bearer ') ? value.slice(7) : null;
    return token
        ? await resolveRunnerCredential(db, token, { driveSync: isDriveSyncRoute(request) })
        : null;
}

function isDriveSyncRoute(request: FastifyRequest) {
    const path = request.url.split('?')[0] ?? '';
    return (
        path.startsWith('/api/agent/drive/') ||
        (request.method === 'GET' &&
            /^\/api\/agent\/artifacts\/(?:by-path|[^/]+\/download)$/u.test(path))
    );
}

export function sendAgentApiError(
    reply: FastifyReply,
    status: number,
    code: string,
    message: string,
    options: {
        handle?: string;
        nextAction?: string;
        retryable?: boolean;
    } = {}
) {
    return reply.code(status).send({ code, message, ...options });
}

export function sendChatLaneRefusal(reply: FastifyReply, cause: unknown) {
    if (!(cause instanceof ChatLaneRefusalError)) {
        return null;
    }
    return sendAgentApiError(reply, 403, cause.code, cause.message, {
        nextAction: cause.nextAction,
    });
}

export function sendAgentReadError(reply: FastifyReply, cause: unknown) {
    const laneRefusal = sendChatLaneRefusal(reply, cause);
    if (laneRefusal) {
        return laneRefusal;
    }
    if (cause instanceof AgentTargetError) {
        return sendAgentApiError(reply, 404, 'INVALID_TARGET', cause.message);
    }
    if (cause instanceof AgentClaimNonceReusedError) {
        return sendAgentApiError(reply, 409, AGENT_IDEMPOTENCY_KEY_REUSED, cause.message);
    }
    if (cause instanceof AgentClaimError) {
        return sendAgentApiError(reply, 409, 'TASK_CONFLICT', cause.message);
    }
    if (cause instanceof ChatArchivedError) {
        return sendAgentApiError(reply, 409, 'TARGET_READ_ONLY', cause.message);
    }
    return sendAgentApiError(reply, 500, 'SERVER_5XX', 'The Server could not read messages.');
}
