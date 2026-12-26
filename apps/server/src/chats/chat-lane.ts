import { and, eq, inArray } from 'drizzle-orm';
import { hearersOf, listHearingCandidates, readHearingPlace } from '../agent-delivery/hearing.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { chatsTable, projectsTable, taskKeysTable, tasksTable } from '../postgres/schema.ts';
import { chatTaskJoin, chatTasksTable } from '../tasks/task-chat-project.ts';
import {
    type LaneProject,
    MentionOutsideProjectError,
    PostOutsideProjectError,
} from './chat-lane-errors.ts';
import { mentionedAgentIds } from './reply-subscriptions.ts';

type Reader = Pick<HausDatabase, 'select'>;

export async function readChatLane(db: Reader, input: { chatId: string; serverId: string }) {
    const [chat] = await db
        .select({ kind: chatsTable.kind, taskProjectId: chatTasksTable.projectId })
        .from(chatsTable)
        .leftJoin(...chatTaskJoin)
        .where(and(eq(chatsTable.serverId, input.serverId), eq(chatsTable.id, input.chatId)))
        .limit(1);
    const projectId = chat?.kind === 'channel' ? input.chatId : chat?.taskProjectId;
    if (!(chat && projectId)) {
        return null;
    }
    const everyone = await listHearingCandidates(db, input.serverId);
    const place = await readHearingPlace(db, { projectId, serverId: input.serverId });
    return {
        everyone,
        isTask: chat.kind === 'task',
        members: hearersOf(everyone, place),
        projectId,
    };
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
    if (outside.length === 0) {
        return;
    }
    const projects = await readLaneProjects(db, input.serverId, [
        lane.projectId,
        ...outside.flatMap((agent) => (agent.homeProjectId ? [agent.homeProjectId] : [])),
    ]);
    throw new MentionOutsideProjectError({
        captains: outside.map((agent) => ({
            handle: agent.handle,
            home: agent.homeProjectId ? (projects.get(agent.homeProjectId) ?? null) : null,
        })),
        room: requireProject(projects, lane.projectId),
        roomIsTask: lane.isTask,
    });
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
    if (
        !lane ||
        lane.members.some((agent) => agent.id === input.agentId) ||
        (lane.isTask && (await isOwnCrewTask(db, input)))
    ) {
        return;
    }
    const sender = lane.everyone.find((agent) => agent.id === input.agentId);
    if (!sender) {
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
        .select({ id: chatsTable.id, key: taskKeysTable.key, name: chatsTable.name })
        .from(chatsTable)
        .leftJoin(
            projectsTable,
            and(
                eq(projectsTable.serverId, chatsTable.serverId),
                eq(projectsTable.chatId, chatsTable.id)
            )
        )
        .leftJoin(
            taskKeysTable,
            and(
                eq(taskKeysTable.serverId, projectsTable.serverId),
                eq(taskKeysTable.id, projectsTable.taskKeyId)
            )
        )
        .where(and(eq(chatsTable.serverId, serverId), inArray(chatsTable.id, projectIds)));
    return new Map<string, LaneProject>(
        rows.map((row) => [row.id, { key: row.key, name: row.name ?? row.id }])
    );
}

function requireProject(projects: Map<string, LaneProject>, projectId: string) {
    const project = projects.get(projectId);
    if (!project) {
        throw new Error(`Project ${projectId} disappeared while checking its Captains.`);
    }
    return project;
}
