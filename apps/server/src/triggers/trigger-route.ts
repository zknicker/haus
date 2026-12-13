import { triggerDedupeKeyMaxLength, triggerPayloadMaxBytes } from '@haus/api';
import type { EffectRuntime } from '@haus/effect';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { AgentDelivery } from '../agent-delivery/delivery.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import type { ServerPostCommitWork } from '../server-post-commit-work.ts';
import { authenticateTrigger, findTriggerFireByDedupeKey, fireTrigger } from './trigger-fire.ts';
import { readBearerSecret, type TriggerClock } from './trigger-model.ts';
import { TriggerRateLimiter } from './trigger-rate-limit.ts';

const NUL = String.fromCharCode(0);
const routeBodyLimit = triggerPayloadMaxBytes * 4;

export interface TriggerRouteOptions {
    clock?: TriggerClock;
    db: HausDatabase;
    delivery: AgentDelivery;
    limiter?: TriggerRateLimiter;
    postCommitWork: ServerPostCommitWork;
    runtime: EffectRuntime<never>;
}

export function registerTriggerRoutes(app: FastifyInstance, options: TriggerRouteOptions) {
    const clock = options.clock ?? { now: () => new Date() };
    const limiter = options.limiter ?? new TriggerRateLimiter();

    return app.register(async (scope) => {
        scope.removeAllContentTypeParsers();
        scope.addContentTypeParser('*', { parseAs: 'buffer' }, (_request, body, done) => {
            done(null, body);
        });
        scope.post<{ Params: { triggerId: string } }>(
            '/api/triggers/:triggerId',
            { bodyLimit: routeBodyLimit },
            (request, reply) => handleTriggerRequest(options, limiter, clock, request, reply)
        );
        scope.setErrorHandler((error, request, reply) => {
            const refusal = bodyRefusal(error);
            if (!refusal) {
                return reply.send(error);
            }
            request.log.info({ err: error }, 'trigger delivery body refused');
            return refuse(reply, refusal.status, refusal.code);
        });
    });
}

type TriggerHttpRequest = FastifyRequest<{ Params: { triggerId: string } }>;

async function handleTriggerRequest(
    options: TriggerRouteOptions,
    limiter: TriggerRateLimiter,
    clock: TriggerClock,
    request: TriggerHttpRequest,
    reply: FastifyReply
) {
    const parsed = readTriggerDelivery(request);
    if (parsed.kind === 'refusal') {
        return refuse(reply, parsed.status, parsed.code);
    }
    const authorized = await authorizeTriggerDelivery(options, limiter, clock, request, parsed);
    if (authorized.kind === 'refusal') {
        if (authorized.retryAfterSeconds) {
            reply.header('retry-after', String(authorized.retryAfterSeconds));
        }
        return refuse(reply, authorized.status, authorized.code);
    }
    if (authorized.kind === 'replay') {
        return reply.code(200).send({
            duplicate: true,
            fireId: authorized.fireId,
            triggerId: authorized.triggerId,
            type: 'trigger_fire',
        });
    }
    const outcome = await fireTrigger(options.db, options, authorized.request, clock);
    if (outcome.status === 'refused') {
        return refuse(reply, outcome.code === 'unauthorized' ? 401 : 409, outcome.code);
    }
    return reply.code(outcome.status === 'duplicate' ? 200 : 202).send({
        ...(outcome.status === 'duplicate' ? { duplicate: true } : {}),
        fireId: outcome.fireId,
        triggerId: outcome.triggerId,
        type: 'trigger_fire',
    });
}

type ParsedTriggerDelivery =
    | { code: string; kind: 'refusal'; status: number }
    | {
          contentType: string | null;
          dedupeKey: string | null;
          kind: 'parsed';
          payload: string;
          secret: string;
      };

function readTriggerDelivery(request: TriggerHttpRequest) {
    const secret = readBearerSecret(request.headers.authorization);
    if (!secret) {
        return {
            code: 'unauthorized',
            kind: 'refusal',
            status: 401,
        } satisfies ParsedTriggerDelivery;
    }
    const body = readPayload(request);
    if (body.refusal) {
        return {
            code: body.refusal,
            kind: 'refusal',
            status: body.status,
        } satisfies ParsedTriggerDelivery;
    }
    const dedupeKey = readDedupeKey(request);
    if (dedupeKey === 'invalid') {
        return {
            code: 'invalid_idempotency_key',
            kind: 'refusal',
            status: 400,
        } satisfies ParsedTriggerDelivery;
    }
    return {
        contentType: readContentType(request),
        dedupeKey,
        kind: 'parsed',
        payload: body.payload,
        secret,
    } satisfies ParsedTriggerDelivery;
}

type AuthorizedTriggerDelivery =
    | { code: string; kind: 'refusal'; retryAfterSeconds?: number; status: number }
    | { fireId: string; kind: 'replay'; triggerId: string }
    | { kind: 'ready'; request: Parameters<typeof fireTrigger>[2] };

async function authorizeTriggerDelivery(
    options: TriggerRouteOptions,
    limiter: TriggerRateLimiter,
    clock: TriggerClock,
    request: TriggerHttpRequest,
    parsed: Exclude<ParsedTriggerDelivery, { kind: 'refusal' }>
) {
    const trigger = await authenticateTrigger(options.db, {
        secret: parsed.secret,
        triggerId: request.params.triggerId,
    });
    if (!trigger) {
        return {
            code: 'unauthorized',
            kind: 'refusal',
            status: 401,
        } satisfies AuthorizedTriggerDelivery;
    }
    const replayed = await findTriggerFireByDedupeKey(options.db, {
        dedupeKey: parsed.dedupeKey,
        serverId: trigger.serverId,
        triggerId: trigger.id,
    });
    if (replayed) {
        return {
            fireId: replayed,
            kind: 'replay',
            triggerId: trigger.id,
        } satisfies AuthorizedTriggerDelivery;
    }
    const limited = limiter.admit(trigger.id, clock.now().getTime());
    if (limited) {
        return {
            code: 'rate_limited',
            kind: 'refusal',
            retryAfterSeconds: limited.retryAfterSeconds,
            status: 429,
        } satisfies AuthorizedTriggerDelivery;
    }
    if (trigger.status === 'disabled') {
        return {
            code: 'trigger_disabled',
            kind: 'refusal',
            status: 409,
        } satisfies AuthorizedTriggerDelivery;
    }
    return {
        kind: 'ready',
        request: {
            contentType: parsed.contentType,
            dedupeKey: parsed.dedupeKey,
            payload: parsed.payload,
            trigger,
        },
    } satisfies AuthorizedTriggerDelivery;
}

function refuse(reply: FastifyReply, status: number, code: string) {
    return reply.code(status).send({ code });
}

export function bodyRefusal(error: unknown) {
    const { code, statusCode } = (error ?? {}) as { code?: string; statusCode?: number };
    if (statusCode === 413 || code === 'FST_ERR_CTP_BODY_TOO_LARGE') {
        return { code: 'payload_too_large', status: 413 } satisfies
            | { code: 'payload_too_large'; status: 413 }
            | { code: 'unsupported_media_type'; status: 415 }
            | null;
    }
    return (
        code?.startsWith('FST_ERR_CTP_') ? { code: 'unsupported_media_type', status: 415 } : null
    ) satisfies
        | { code: 'payload_too_large'; status: 413 }
        | { code: 'unsupported_media_type'; status: 415 }
        | null;
}

function readPayload(request: FastifyRequest) {
    const raw = Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0);
    if (raw.byteLength > triggerPayloadMaxBytes) {
        return { payload: '', refusal: 'payload_too_large', status: 413 } satisfies
            | { payload: string; refusal: null; status: 200 }
            | { payload: ''; refusal: 'payload_too_large'; status: 413 }
            | { payload: ''; refusal: 'unsupported_media_type'; status: 415 };
    }
    try {
        const payload = new TextDecoder('utf-8', { fatal: true }).decode(raw);
        return (
            payload.includes(NUL)
                ? { payload: '', refusal: 'unsupported_media_type', status: 415 }
                : { payload, refusal: null, status: 200 }
        ) satisfies
            | { payload: string; refusal: null; status: 200 }
            | { payload: ''; refusal: 'payload_too_large'; status: 413 }
            | { payload: ''; refusal: 'unsupported_media_type'; status: 415 };
    } catch {
        return { payload: '', refusal: 'unsupported_media_type', status: 415 } satisfies
            | { payload: string; refusal: null; status: 200 }
            | { payload: ''; refusal: 'payload_too_large'; status: 413 }
            | { payload: ''; refusal: 'unsupported_media_type'; status: 415 };
    }
}

function readDedupeKey(request: FastifyRequest) {
    const header = request.headers['idempotency-key'];
    const value = (Array.isArray(header) ? header[0] : header)?.trim();
    if (!value) {
        return null;
    }
    return (value.length > triggerDedupeKeyMaxLength ? 'invalid' : value) satisfies
        | string
        | null
        | 'invalid';
}

function readContentType(request: FastifyRequest) {
    const header = request.headers['content-type'];
    const value = (Array.isArray(header) ? header[0] : header)?.trim();
    return value && value.length > 0 ? value : null;
}
