import { channelNameSchema } from '@haus/api';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import type { AgentDelivery } from '../agent-delivery/delivery.ts';
import { MessageCauseError } from '../automations/message-cause.ts';
import { addChannelMembers } from '../channels/add-channel-members.ts';
import { archiveChannel } from '../channels/archive-channel.ts';
import {
    ChannelDeniedError,
    ChannelMemberNotFoundError,
    ChannelNotFoundError,
    ChannelRefusalError,
} from '../channels/channel-errors.ts';
import { removeChannelMember } from '../channels/remove-channel-member.ts';
import {
    AgentMessageContentTooLongError,
    AgentSendConflictError,
} from '../chats/send-agent-message-errors.ts';
import type { ResolvedRunner } from '../computers/runner-credentials.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { type PreparedRealtimeEvent, publishRealtime } from '../realtime/topic.ts';
import type { ServerPostCommitWork } from '../server-post-commit-work.ts';
import { announceAgentSend } from './announce-agent-send.ts';
import { authorizeAgentRunner, sendAgentApiError, sendChatLaneRefusal } from './auth.ts';
import { createAgentChannel } from './channel-create.ts';
import { resolveChannelMembers } from './channel-member-refs.ts';
import { listAgentChannels, readAgentChannel, readAgentChannelMembers } from './channel-view.ts';
import { AgentTargetError, resolveAgentTarget } from './resolve-target.ts';

const channelTargetSchema = z.string().trim().startsWith('#').max(200);
const handlesSchema = z.array(z.string().trim().min(1).max(128)).max(100);
const targetSchema = z.object({ target: channelTargetSchema }).strict();
const addSchema = targetSchema.extend({ members: handlesSchema.min(1) });
const createSchema = z
    .object({
        compositionId: z.string().trim().min(1).max(200).optional(),
        content: z
            .string()
            .max(32_000)
            .refine((content) => content.trim().length > 0),
        from: z.string().trim().min(1).max(200).optional(),
        members: handlesSchema.default([]),
        name: channelNameSchema,
        nonce: z.string().trim().min(1).max(128),
    })
    .strict();

interface ChannelWrite {
    actor: { agentId: string; kind: 'agent' };
    chatId: string;
    serverId: string;
}

export function registerAgentChannelRoutes(
    app: FastifyInstance,
    options: {
        agentDelivery: AgentDelivery;
        db: HausDatabase;
        postCommitWork: ServerPostCommitWork;
    }
) {
    const { agentDelivery, db } = options;

    app.get('/api/agent/channels', (request, reply) =>
        answer(db, request, reply, z.object({}), async (runner) => ({
            channels: await listAgentChannels(db, runner),
        }))
    );

    app.get('/api/agent/channels/members', (request, reply) =>
        answer(db, request, reply, targetSchema, (runner, { target }) =>
            readAgentChannelMembers(db, runner, target)
        )
    );

    app.post('/api/agent/channels', (request, reply) =>
        answer(db, request, reply, createSchema, async (runner, input) => {
            const created = await createAgentChannel(db, agentDelivery, runner, input);
            if (created.state === 'exists') {
                return created;
            }
            const { channel, chatId, events, result, state } = created;
            publishRealtime(events);
            await announceAgentSend(options, runner, {
                chatId,
                compositionId: input.compositionId,
                result,
            });
            return { channel, message: result.message, state };
        })
    );

    app.post('/api/agent/channels/add', (request, reply) =>
        answer(db, request, reply, addSchema, (runner, input) =>
            writeChannel(db, runner, input.target, async (tx, write) =>
                addChannelMembers(tx, {
                    ...write,
                    ...(await resolveChannelMembers(tx, runner.serverId, input.members)),
                })
            )
        )
    );

    app.post('/api/agent/channels/leave', (request, reply) =>
        answer(db, request, reply, targetSchema, (runner, { target }) =>
            writeChannel(db, runner, target, (tx, write) =>
                removeChannelMember(tx, { ...write, agentId: runner.agentId })
            )
        )
    );

    app.post('/api/agent/channels/archive', (request, reply) =>
        answer(db, request, reply, targetSchema, (runner, { target }) =>
            writeChannel(db, runner, target, archiveChannel)
        )
    );
}

async function writeChannel(
    db: HausDatabase,
    runner: ResolvedRunner,
    target: string,
    write: (
        tx: HausDatabase,
        input: ChannelWrite
    ) => Promise<{ events: readonly PreparedRealtimeEvent[] }>
) {
    const { channel, events } = await db.transaction(async (tx) => {
        const chatId = await resolveAgentTarget(tx, runner, target);
        const written = await write(tx, {
            actor: { agentId: runner.agentId, kind: 'agent' },
            chatId,
            serverId: runner.serverId,
        });
        return { channel: await readAgentChannel(tx, runner, chatId), events: written.events };
    });
    publishRealtime([...events]);
    return { channel };
}

async function answer<Schema extends z.ZodType>(
    db: HausDatabase,
    request: FastifyRequest,
    reply: FastifyReply,
    schema: Schema,
    action: (runner: ResolvedRunner, input: z.output<Schema>) => Promise<unknown>
) {
    const runner = await authorizeAgentRunner(db, request);
    if (!runner) {
        return sendAgentApiError(
            reply,
            401,
            'MISSING_TOKEN',
            'A valid runner credential is required.'
        );
    }
    const parsed = schema.safeParse(request.method === 'GET' ? request.query : request.body);
    if (!parsed.success) {
        return sendAgentApiError(reply, 400, 'INVALID_ARG', 'The channel request was invalid.');
    }
    try {
        return await action(runner, parsed.data);
    } catch (cause) {
        return sendAgentChannelError(reply, cause);
    }
}

function sendAgentChannelError(reply: FastifyReply, cause: unknown) {
    const laneRefusal = sendChatLaneRefusal(reply, cause);
    if (laneRefusal) {
        return laneRefusal;
    }
    if (cause instanceof ChannelRefusalError) {
        return sendAgentApiError(reply, 409, cause.code, cause.message);
    }
    if (cause instanceof ChannelDeniedError) {
        return sendAgentApiError(reply, 403, 'CHANNEL_DENIED', cause.message);
    }
    if (
        cause instanceof AgentTargetError ||
        cause instanceof ChannelNotFoundError ||
        cause instanceof ChannelMemberNotFoundError
    ) {
        return sendAgentApiError(reply, 404, 'INVALID_TARGET', cause.message);
    }
    if (cause instanceof AgentSendConflictError) {
        return sendAgentApiError(reply, 409, 'SEND_FAILED', cause.message);
    }
    if (cause instanceof AgentMessageContentTooLongError || cause instanceof MessageCauseError) {
        return sendAgentApiError(reply, 400, 'INVALID_ARG', cause.message);
    }
    return sendAgentApiError(
        reply,
        500,
        'SERVER_5XX',
        'The Server could not finish the channel request.'
    );
}
