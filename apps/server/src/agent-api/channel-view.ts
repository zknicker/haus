import { and, asc, eq, isNotNull } from 'drizzle-orm';
import { listChannels } from '../channels/list-channels.ts';
import type { ResolvedRunner } from '../computers/runner-credentials.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    agentsTable,
    channelMembersTable,
    serverMembershipsTable,
    usersTable,
} from '../postgres/schema.ts';
import { AgentTargetError, resolveAgentTarget } from './resolve-target.ts';

type Reader = Pick<HausDatabase, 'select'>;

export async function listAgentChannels(db: Reader, runner: ResolvedRunner) {
    const channels = await listChannels(db, { serverId: runner.serverId });
    return [
        ...channels.filter(({ archivedAt }) => archivedAt === null),
        ...channels.filter(({ archivedAt }) => archivedAt !== null),
    ].map((channel) => ({
        archived: channel.archivedAt !== null,
        id: channel.id,
        member: channel.captains.some(({ agentId }) => agentId === runner.agentId),
        members: [...channel.captains, ...channel.people].flatMap(({ handle }) => handle ?? []),
        name: channel.name,
    }));
}

export async function readAgentChannel(db: Reader, runner: ResolvedRunner, chatId: string) {
    const channel = (await listAgentChannels(db, runner)).find(({ id }) => id === chatId);
    if (!channel) {
        throw new AgentTargetError('That channel does not exist.');
    }
    return channel;
}

export async function readAgentChannelMembers(
    db: HausDatabase,
    runner: ResolvedRunner,
    target: string
) {
    const channel = await readAgentChannel(
        db,
        runner,
        await resolveAgentTarget(db, runner, target)
    );
    const { serverId } = runner;
    const inChannel = and(
        eq(channelMembersTable.serverId, serverId),
        eq(channelMembersTable.chatId, channel.id)
    );
    const captains = await db
        .select({ description: agentsTable.description, handle: agentsTable.handle })
        .from(channelMembersTable)
        .innerJoin(
            agentsTable,
            and(
                eq(agentsTable.serverId, channelMembersTable.serverId),
                eq(agentsTable.id, channelMembersTable.agentId)
            )
        )
        .where(inChannel)
        .orderBy(asc(agentsTable.handle));
    const people = await db
        .select({
            description: usersTable.description,
            handle: serverMembershipsTable.handle,
            timezone: usersTable.timezone,
        })
        .from(channelMembersTable)
        .innerJoin(
            serverMembershipsTable,
            and(
                eq(serverMembershipsTable.serverId, channelMembersTable.serverId),
                eq(serverMembershipsTable.userId, channelMembersTable.userId)
            )
        )
        .innerJoin(usersTable, eq(usersTable.id, channelMembersTable.userId))
        .where(and(inChannel, isNotNull(serverMembershipsTable.handle)))
        .orderBy(asc(serverMembershipsTable.handle));
    return {
        members: [
            ...captains.map((captain) => ({ ...captain, role: 'agent' as const })),
            ...people.map((person) => ({ ...person, role: 'human' as const })),
        ],
        target: `#${channel.name}`,
    };
}
