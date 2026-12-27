import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { AgentDelivery } from '../agent-delivery/delivery.ts';
import type { AttachmentRoot } from '../attachments/attachment-root.ts';
import { closeOpenDecisions } from '../decisions/close-open-decisions.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentInboxTable, projectsTable } from '../postgres/schema.ts';
import { projectUpdatedTopic } from '../realtime/topics.ts';
import { requireServerMembership } from '../servers/server-access.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { memberTaskActor } from '../tasks/task-actor.ts';
import { archiveProjectTasks } from '../tasks/task-bulk-archive.ts';
import { listProjectTaskChatIds } from '../tasks/task-chat.ts';
import type { HausUser } from '../users/haus-user.ts';
import { purgeDeletedProject } from './project-deletion.ts';
import { ProjectLifecycleDeniedError } from './project-errors.ts';
import { refuseProjectWithHomeAgents } from './project-homes.ts';
import { requireProject } from './project-read.ts';

interface ProjectTarget {
    projectId: string;
    serverId: string;
}

export async function archiveProject(
    db: HausDatabase,
    member: HausUser | null,
    input: ProjectTarget
) {
    return await db.transaction(async (tx) => {
        await lockServerRow(tx, input.serverId);
        const operator = await requireOperator(tx, member, input.serverId);
        const project = await requireProject(tx, input);
        await refuseProjectWithHomeAgents(tx, input);
        if (project.archivedAt) {
            return { events: [], project };
        }
        await tx
            .update(projectsTable)
            .set({ archivedAt: new Date(), archivedByUserId: operator.id })
            .where(projectRow(input));
        await discardQueuedTaskWork(tx, {
            chatIds: await listProjectTaskChatIds(tx, {
                projectIds: [input.projectId],
                serverId: input.serverId,
            }),
            serverId: input.serverId,
        });
        return {
            events: [projectUpdatedTopic.prepare(input)],
            project: await requireProject(tx, input),
        };
    });
}

export async function unarchiveProject(
    db: HausDatabase,
    member: HausUser | null,
    input: ProjectTarget
) {
    return await db.transaction(async (tx) => {
        await lockServerRow(tx, input.serverId);
        await requireOperator(tx, member, input.serverId);
        const project = await requireProject(tx, input);
        if (!project.archivedAt) {
            return { events: [], project };
        }
        await tx
            .update(projectsTable)
            .set({ archivedAt: null, archivedByUserId: null })
            .where(projectRow(input));
        return {
            events: [projectUpdatedTopic.prepare(input)],
            project: await requireProject(tx, input),
        };
    });
}

export async function deleteProject(
    db: HausDatabase,
    attachmentRoot: AttachmentRoot,
    member: HausUser | null,
    input: ProjectTarget & { confirmation: string },
    agentDelivery: AgentDelivery
) {
    const target = { projectId: input.projectId, serverId: input.serverId };
    const { events, tasks } = await db.transaction(async (tx) => {
        await lockServerRow(tx, input.serverId);
        const operator = await requireOperator(tx, member, input.serverId);
        const project = await requireProject(tx, input);
        if (input.confirmation !== project.name) {
            throw new ProjectLifecycleDeniedError('Type the Project name exactly to delete it.');
        }
        await refuseProjectWithHomeAgents(tx, input);
        const archived = await archiveProjectTasks(tx, agentDelivery, {
            ...target,
            actor: memberTaskActor(member),
        });
        await tx
            .update(projectsTable)
            .set({ deletedAt: new Date(), deletedByUserId: operator.id })
            .where(projectRow(input));
        const chatIds = await listProjectTaskChatIds(tx, {
            projectIds: [input.projectId],
            serverId: input.serverId,
        });
        await discardQueuedTaskWork(tx, { chatIds, serverId: input.serverId });
        const decisionEvents = await closeOpenDecisions(tx, input.serverId, {
            chatIds,
            reason: 'source_closed',
        });
        return {
            events: [projectUpdatedTopic.prepare(target), ...archived.events, ...decisionEvents],
            tasks: archived,
        };
    });
    try {
        await purgeDeletedProject(db, attachmentRoot, target);
    } catch (error) {
        console.error('[haus] Project purge failed; boot sweep will retry', {
            error: error instanceof Error ? error.message : String(error),
            projectId: input.projectId,
            serverId: input.serverId,
        });
    }
    return { events, receipt: target, taskSessions: tasks.sessions, taskWakes: tasks.wakes };
}

async function requireOperator(
    db: Pick<HausDatabase, 'select'>,
    member: HausUser | null,
    serverId: string
) {
    const server = await requireServerMembership(db, member, serverId);
    if (!member || (server.role !== 'owner' && server.role !== 'admin')) {
        throw new ProjectLifecycleDeniedError();
    }
    return member;
}

function projectRow(input: ProjectTarget) {
    return and(eq(projectsTable.serverId, input.serverId), eq(projectsTable.id, input.projectId));
}

async function discardQueuedTaskWork(
    tx: Pick<HausDatabase, 'delete'>,
    input: { chatIds: string[]; serverId: string }
) {
    await tx
        .delete(agentInboxTable)
        .where(
            and(
                eq(agentInboxTable.serverId, input.serverId),
                inArray(agentInboxTable.chatId, input.chatIds),
                isNull(agentInboxTable.runId),
                eq(agentInboxTable.state, 'queued')
            )
        );
}
