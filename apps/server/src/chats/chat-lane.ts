import { and, eq, inArray, isNull } from 'drizzle-orm';
import { listHearers, listHearingCandidates } from '../agent-delivery/hearing.ts';
import { listChannelCaptains } from '../channels/channel-members.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    channelMembersTable,
    chatsTable,
    projectsTable,
    serverMembershipsTable,
    taskKeysTable,
    tasksTable,
    usersTable,
} from '../postgres/schema.ts';
import { chatTaskJoin, chatTasksTable } from '../tasks/task-chat-project.ts';
import {
    type LaneProject,
    MentionOutsideChannelError,
    MentionOutsideProjectError,
    PostOutsideChannelError,
    PostOutsideProjectError,
} from './chat-lane-errors.ts';
import { mentionedUserIds } from './mentioned-user-ids.ts';
import { mentionedAgentIds } from './reply-subscriptions.ts';

type Reader = Pick<HausDatabase, 'select'>;
type Lane = NonNullable<Awaited<ReturnType<typeof readChatLane>>>;
type ChannelLane = Extract<Lane, { kind: 'channel' }>;
type TaskLane = Extract<Lane, { kind: 'task' }>;

export async function readChatLane(db: Reader, input: { chatId: string; serverId: string }) {
    const [chat] = await db
        .select({
            kind: chatsTable.kind,
            name: chatsTable.name,
            taskProjectId: chatTasksTable.projectId,
        })
        .from(chatsTable)
        .leftJoin(...chatTaskJoin)
        .where(and(eq(chatsTable.serverId, input.serverId), eq(chatsTable.id, input.chatId)))
        .limit(1);
    if (chat?.kind === 'channel' && chat.name) {
        return {
            everyone: await listHearingCandidates(db, input.serverId),
            kind: 'channel' as const,
            members: await listChannelCaptains(db, input),
            name: chat.name,
        };
    }
    if (chat?.kind === 'task' && chat.taskProjectId) {
        const projectId = chat.taskProjectId;
        return {
            everyone: await listHearingCandidates(db, input.serverId),
            kind: 'task' as const,
            members: await listHearers(db, { projectId, serverId: input.serverId }),
            projectId,
        };
    }
    return null;
}

export async function requireMentionsInLane(
    db: Reader,
    input: { chatId: string; content: string; serverId: string }
) {
    const lane = await readChatLane(db, input);
    if (!lane) {
        return;
    }
    const memberIds = new Set(lane.members.map((agent) => agent.id));
    const mentioned = mentionedAgentIds(input.content, lane.everyone);
    const outside = lane.everyone.filter(
        (agent) => mentioned.has(agent.id) && !memberIds.has(agent.id)
    );
    if (lane.kind === 'channel') {
        await refuseOutsideChannel(db, input, { captains: outside, lane });
        return;
    }
    if (outside.length > 0) {
        await refuseOutsideProject(db, input.serverId, { captains: outside, lane });
    }
}

export async function requireAgentMessageInLane(
    db: Reader,
    input: {
        agentId: string;
        chatId: string;
        content: string;
        serverId: string;
        spoken?: boolean;
    }
) {
    await requireAgentPostsInLane(db, input);
    if (!input.spoken) {
        await requireMentionsInLane(db, input);
    }
}

export async function requireAgentPostsInLane(
    db: Reader,
    input: { agentId: string; chatId: string; serverId: string }
) {
    const lane = await readChatLane(db, input);
    if (!lane || lane.members.some((agent) => agent.id === input.agentId)) {
        return;
    }
    const sender = lane.everyone.find((agent) => agent.id === input.agentId);
    if (lane.kind === 'channel') {
        throw new PostOutsideChannelError({ channel: lane.name, handle: sender?.handle ?? null });
    }
    if (!sender || (await isOwnCrewTask(db, input))) {
        return;
    }
    const projects = await readLaneProjects(db, input.serverId, [
        lane.projectId,
        ...(sender.homeProjectId ? [sender.homeProjectId] : []),
    ]);
    throw new PostOutsideProjectError({
        captains: lane.members.map((agent) => agent.handle),
        home: sender.homeProjectId ? (projects.get(sender.homeProjectId) ?? null) : null,
        room: requireProject(projects, lane.projectId),
    });
}

async function refuseOutsideChannel(
    db: Reader,
    input: { chatId: string; content: string; serverId: string },
    outside: { captains: ChannelLane['everyone']; lane: ChannelLane }
) {
    const people = await listPeopleOutsideChannel(db, input);
    if (outside.captains.length + people.length === 0) {
        return;
    }
    throw new MentionOutsideChannelError({
        channel: outside.lane.name,
        handles: [...outside.captains, ...people].flatMap(({ handle }) => handle ?? []),
        withoutHandle: people.flatMap(({ displayName, handle }) =>
            handle ? [] : (displayName ?? 'Someone')
        ),
    });
}

async function listPeopleOutsideChannel(
    db: Reader,
    input: { chatId: string; content: string; serverId: string }
) {
    const mentioned = mentionedUserIds(input.content);
    if (mentioned.length === 0) {
        return [];
    }
    return await db
        .select({ displayName: usersTable.displayName, handle: serverMembershipsTable.handle })
        .from(serverMembershipsTable)
        .innerJoin(usersTable, eq(usersTable.id, serverMembershipsTable.userId))
        .leftJoin(
            channelMembersTable,
            and(
                eq(channelMembersTable.serverId, serverMembershipsTable.serverId),
                eq(channelMembersTable.userId, serverMembershipsTable.userId),
                eq(channelMembersTable.chatId, input.chatId)
            )
        )
        .where(
            and(
                eq(serverMembershipsTable.serverId, input.serverId),
                inArray(serverMembershipsTable.userId, mentioned),
                isNull(serverMembershipsTable.revokedAt),
                isNull(channelMembersTable.chatId)
            )
        );
}

async function refuseOutsideProject(
    db: Reader,
    serverId: string,
    outside: { captains: TaskLane['everyone']; lane: TaskLane }
) {
    const projects = await readLaneProjects(db, serverId, [
        outside.lane.projectId,
        ...outside.captains.flatMap((agent) => (agent.homeProjectId ? [agent.homeProjectId] : [])),
    ]);
    throw new MentionOutsideProjectError({
        captains: outside.captains.map((agent) => ({
            handle: agent.handle,
            home: agent.homeProjectId ? (projects.get(agent.homeProjectId) ?? null) : null,
        })),
        room: requireProject(projects, outside.lane.projectId),
    });
}

async function isOwnCrewTask(
    db: Reader,
    input: { agentId: string; chatId: string; serverId: string }
) {
    const [task] = await db
        .select({ id: tasksTable.id })
        .from(tasksTable)
        .where(
            and(
                eq(tasksTable.serverId, input.serverId),
                eq(tasksTable.chatId, input.chatId),
                eq(tasksTable.captainId, input.agentId)
            )
        )
        .limit(1);
    return task !== undefined;
}

async function readLaneProjects(db: Reader, serverId: string, projectIds: string[]) {
    const rows = await db
        .select({ id: projectsTable.id, key: taskKeysTable.key, name: projectsTable.name })
        .from(projectsTable)
        .innerJoin(
            taskKeysTable,
            and(
                eq(taskKeysTable.serverId, projectsTable.serverId),
                eq(taskKeysTable.id, projectsTable.taskKeyId)
            )
        )
        .where(and(eq(projectsTable.serverId, serverId), inArray(projectsTable.id, projectIds)));
    return new Map<string, LaneProject>(rows.map(({ id, key, name }) => [id, { key, name }]));
}

function requireProject(projects: Map<string, LaneProject>, projectId: string) {
    const project = projects.get(projectId);
    if (!project) {
        throw new Error(`Project ${projectId} disappeared while checking its Captains.`);
    }
    return project;
}
