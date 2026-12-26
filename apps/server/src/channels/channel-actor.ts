import { and, eq } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable } from '../postgres/schema.ts';
import { requireServerMembership, ServerAccessDeniedError } from '../servers/server-access.ts';
import type { HausUser } from '../users/haus-user.ts';
import { ChannelDeniedError } from './channel-errors.ts';
import { isChannelMember } from './channel-members.ts';

export type ChannelActor = { agentId: string; kind: 'agent' } | { kind: 'user'; userId: string };

type Reader = Pick<HausDatabase, 'select'>;

export function memberChannelActor(member: HausUser | null) {
    if (!member) {
        throw new ServerAccessDeniedError();
    }
    return { kind: 'user', userId: member.id } satisfies ChannelActor;
}

export async function requireChannelActor(
    db: Reader,
    input: { actor: ChannelActor; serverId: string }
) {
    const { actor, serverId } = input;
    if (actor.kind === 'user') {
        await requireServerMembership(db, { id: actor.userId }, serverId);
        return;
    }
    const [agent] = await db
        .select({ kind: agentsTable.kind, retiredAt: agentsTable.retiredAt })
        .from(agentsTable)
        .where(and(eq(agentsTable.serverId, serverId), eq(agentsTable.id, actor.agentId)))
        .limit(1);
    if (agent?.kind !== 'captain' || agent.retiredAt) {
        throw new ChannelDeniedError('Only people and Captains can manage channels.');
    }
}

export async function requireChannelManager(
    db: Reader,
    input: { actor: ChannelActor; chatId: string; serverId: string }
) {
    const { actor, chatId, serverId } = input;
    await requireChannelActor(db, input);
    if (
        actor.kind === 'agent' &&
        !(await isChannelMember(db, { agentId: actor.agentId, chatId, serverId }))
    ) {
        throw new ChannelDeniedError('Join this channel before changing it.');
    }
}
