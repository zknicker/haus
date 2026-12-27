import type { TaskArchiveInput } from '@haus/api';
import { and, eq, type SQL, sql } from 'drizzle-orm';
import type { AgentDelivery } from '../agent-delivery/delivery.ts';
import { closeOpenDecisions } from '../decisions/close-open-decisions.ts';
import { handBackArchivedTaskIssues } from '../issues/issue-handback.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { projectsTable, tasksTable } from '../postgres/schema.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { reportTaskArchived } from './crew-ending.ts';
import { requireTaskActor, type TaskActor } from './task-actor.ts';
import { cancelTaskReminders } from './task-close-reminders.ts';
import {
    readTaskDescendants,
    requireTaskAgentAccess,
    requireTaskAncestorsActive,
    requireTaskChildCapacity,
} from './task-descendants.ts';
import {
    requireTaskPlace,
    requireTaskVersion,
    TaskInvariantError,
    TaskProjectArchivedError,
} from './task-errors.ts';
import { prepareTaskUpdatedEvent } from './task-events.ts';
import { type LockedTask, lockTask, readTask } from './task-read.ts';
import { rotateTaskSession } from './task-session.ts';
import type { TaskWriteResult } from './task-write-result.ts';

type Tx = Parameters<Parameters<HausDatabase['transaction']>[0]>[0];

export async function archiveTask(
    db: HausDatabase,
    actor: TaskActor,
    agentDelivery: AgentDelivery,
    input: TaskArchiveInput
) {
    return await db.transaction(async (tx) => {
        const current = await lockForArchive(tx, actor, input);
        return await archiveLockedTask(tx, actor, agentDelivery, current);
    });
}

export async function archiveLockedTask(
    tx: Tx,
    actor: TaskActor,
    _agentDelivery: AgentDelivery,
    current: LockedTask
) {
    const root = await archiveOneLockedTask(tx, actor, current);
    const descendants = await archiveLockedDescendants(tx, actor, current);
    return {
        ...root,
        events: [...root.events, ...descendants.events],
        sessions: [...(root.sessions ?? []), ...descendants.sessions],
        wakes: [...root.wakes, ...descendants.wakes],
    } satisfies TaskWriteResult;
}

export async function unarchiveTask(db: HausDatabase, actor: TaskActor, input: TaskArchiveInput) {
    return await db.transaction(async (tx) => {
        const current = await lockForArchive(tx, actor, input);
        return await restoreLockedTask(tx, current);
    });
}

export async function restoreLockedTask(tx: Tx, current: LockedTask) {
    if (current.archivedAt === null) {
        const unchanged: TaskWriteResult = {
            events: [],
            task: await readTask(tx, current.serverId, current.id),
            wakes: [],
        };
        return unchanged;
    }
    requireTaskPlace(current);
    await requireProjectActive(tx, current);
    const parent = await requireTaskAncestorsActive(tx, current);
    if (parent?.agentId) {
        await requireTaskChildCapacity(tx, {
            parentAgentId: parent.agentId,
            serverId: current.serverId,
        });
    }
    if (current.agentId && !current.computerId) {
        throw new TaskInvariantError(
            'This Task’s Machine was removed, so it stays archived. Start a new Task instead.'
        );
    }
    await setArchivedAt(tx, current, null);
    const sessions = current.agentId
        ? [
              await rotateTaskSession(tx, {
                  agentId: current.agentId,
                  archived: false,
                  chatId: current.chatId,
                  serverId: current.serverId,
              }),
          ]
        : [];
    const task = await readTask(tx, current.serverId, current.id);
    const result: TaskWriteResult = {
        events: [prepareTaskUpdatedEvent(task)],
        sessions,
        task,
        wakes: [],
    };
    return result;
}

export async function lockForArchive(tx: Tx, actor: TaskActor, input: TaskArchiveInput) {
    await lockServerRow(tx, input.serverId);
    await requireTaskActor(tx, input.serverId, actor);
    const current = await lockTask(tx, input.serverId, input.taskId);
    await requireTaskAgentAccess(tx, actor, current, 'archive or restore');
    requireTaskVersion(current.version, input.expectedVersion);
    return current;
}

async function archiveLockedDescendants(tx: Tx, actor: TaskActor, parent: LockedTask) {
    const descendants = await readTaskDescendants(tx, parent);
    const archived = [];
    for (const descendant of descendants) {
        const current = await lockTask(tx, parent.serverId, descendant.id);
        archived.push(await archiveOneLockedTask(tx, actor, current));
    }
    return {
        events: archived.flatMap((result) => result.events),
        sessions: archived.flatMap((result) => result.sessions ?? []),
        wakes: archived.flatMap((result) => result.wakes),
    };
}

async function archiveOneLockedTask(tx: Tx, actor: TaskActor, current: LockedTask) {
    const { serverId } = current;
    if (current.archivedAt !== null) {
        return {
            events: [],
            sessions: [],
            task: await readTask(tx, serverId, current.id),
            wakes: [],
        } satisfies TaskWriteResult;
    }
    requireTaskPlace(current);
    await setArchivedAt(tx, current, sql`now()`);
    const reminderEvents = await cancelTaskReminders(tx, { chatId: current.chatId, serverId });
    const issues = await handBackArchivedTaskIssues(tx, { actor, serverId, taskId: current.id });
    const decisionEvents = await closeOpenDecisions(tx, serverId, {
        chatIds: [current.chatId],
        reason: 'source_closed',
    });
    const sessions = current.agentId
        ? [
              await rotateTaskSession(tx, {
                  agentId: current.agentId,
                  archived: true,
                  chatId: current.chatId,
                  serverId,
              }),
          ]
        : [];
    const task = await readTask(tx, serverId, current.id);
    return {
        events: [
            prepareTaskUpdatedEvent(task),
            ...reminderEvents,
            ...issues.events,
            ...decisionEvents,
        ],
        sessions,
        task,
        wakes: [
            ...issues.agentWakes,
            ...(await reportTaskArchived(tx, actor, { ...current, version: task.version })),
        ],
    } satisfies TaskWriteResult;
}

async function requireProjectActive(tx: Tx, task: LockedTask) {
    const [project] = await tx
        .select({ archivedAt: projectsTable.archivedAt })
        .from(projectsTable)
        .where(and(eq(projectsTable.serverId, task.serverId), eq(projectsTable.id, task.projectId)))
        .limit(1);
    if (project?.archivedAt) {
        throw new TaskProjectArchivedError();
    }
}

async function setArchivedAt(
    tx: Tx,
    task: { id: string; serverId: string },
    archivedAt: SQL | null
) {
    await tx
        .update(tasksTable)
        .set({ archivedAt, updatedAt: sql`now()`, version: sql`${tasksTable.version} + 1` })
        .where(and(eq(tasksTable.serverId, task.serverId), eq(tasksTable.id, task.id)));
}
