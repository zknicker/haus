import type { HausAgentMessage } from '@haus/api';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { ResolvedRunner } from '../computers/runner-credentials.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, chatsTable } from '../postgres/schema.ts';
import { parseTaskTarget, resolveTaskTargetChat } from './resolve-task-target.ts';

export async function resolveAgentTarget(db: HausDatabase, runner: ResolvedRunner, target: string) {
    const taskShortId = parseTaskTarget(target);
    if (taskShortId) {
        return await requireTaskTarget(db, runner, taskShortId);
    }
    if (target.startsWith('#')) {
        const [channelName, messageShortId, ...extra] = target.slice(1).split(':');
        if (!channelName || extra.length > 0) {
            throw new AgentTargetError();
        }
        if (messageShortId) {
            throw new MessageTargetRefusedError(`#${channelName}`, messageShortId);
        }
        const [channel] = await db
            .select({ id: chatsTable.id })
            .from(chatsTable)
            .where(
                and(
                    eq(chatsTable.serverId, runner.serverId),
                    eq(chatsTable.kind, 'channel'),
                    sql`lower(${chatsTable.name}) = lower(${channelName})`,
                    isNull(chatsTable.deletedAt)
                )
            )
            .limit(1);
        if (channel) {
            return channel.id;
        }
        throw new AgentTargetError();
    }

    if (target.startsWith(captainTargetPrefix)) {
        const captain = await resolveCaptainTarget(db, runner.serverId, target);
        if (captain.agentId !== runner.agentId) {
            throw new AgentTargetError(
                `Only @${captain.handle} reads that chat. haus message send --target ${formatCaptainTarget(captain.handle)} reaches them.`
            );
        }
        return captain.chatId;
    }

    throw new AgentTargetError();
}

export async function resolveCaptainTarget(
    db: Pick<HausDatabase, 'select'>,
    serverId: string,
    target: string
) {
    const [handle, messageShortId, ...extra] = target.slice(captainTargetPrefix.length).split(':');
    if (!handle || extra.length > 0) {
        throw new AgentTargetError();
    }
    if (messageShortId) {
        throw new MessageTargetRefusedError(formatCaptainTarget(handle), messageShortId);
    }
    const [captain] = await db
        .select({ agentId: agentsTable.id, chatId: chatsTable.id, handle: agentsTable.handle })
        .from(chatsTable)
        .innerJoin(
            agentsTable,
            and(
                eq(agentsTable.serverId, chatsTable.serverId),
                eq(agentsTable.id, chatsTable.captainAgentId)
            )
        )
        .where(
            and(
                eq(chatsTable.serverId, serverId),
                eq(chatsTable.kind, 'captain'),
                sql`lower(${agentsTable.handle}) = lower(${handle})`,
                isNull(agentsTable.retiredAt)
            )
        )
        .limit(1);
    if (!captain) {
        throw new AgentTargetError(`No Captain here is @${handle}.`);
    }
    return captain;
}

async function requireTaskTarget(db: HausDatabase, runner: ResolvedRunner, taskShortId: string) {
    const task = await resolveTaskTargetChat(db, runner, taskShortId);
    if (!task) {
        throw new AgentTargetError();
    }
    return task.chatId;
}

export const captainTargetPrefix = 'captain:@';

export function formatCaptainTarget(handle: string) {
    return `${captainTargetPrefix}${handle}`;
}

/** Where an answer to a message goes: back to the Captain who sent it, or to the chat it is in. */
export function replyTarget(message: Pick<HausAgentMessage, 'sender'>, chatTarget: string) {
    const { handle, type } = message.sender;
    return type === 'agent' && handle && chatTarget.startsWith(captainTargetPrefix)
        ? formatCaptainTarget(handle)
        : chatTarget;
}

export class AgentTargetError extends Error {
    constructor(message = 'That target does not exist.') {
        super(message);
        this.name = 'AgentTargetError';
    }
}

export class MessageTargetRefusedError extends AgentTargetError {
    constructor(parent: string, shortId: string) {
        super(
            `"${parent}:${shortId}" names a side conversation on a message, and Haus has none. ` +
                `Reply inline instead: haus message send --target "${parent}" --reply-to ${shortId}. ` +
                'A Task is the place for one piece of work; start one from a channel message: ' +
                'haus task start --target "#channel" --from <shortid> --title <text>.'
        );
        this.name = 'MessageTargetRefusedError';
    }
}

export function escapeLike(value: string) {
    return value.replaceAll(/[\\%_]/gu, '\\$&');
}
