import type { Task, TaskActivity } from '@haus/api';
import { and, asc, eq, inArray, not, type SQL } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { chatsTable, tasksTable } from '../postgres/schema.ts';
import { actorVisibleChats } from './actor-visible-chats.ts';
import { taskActivitySql } from './task-activity.ts';
import { actorFromColumns, type TaskActor } from './task-actor.ts';
import { TaskNotFoundError } from './task-errors.ts';
import { taskFollowedSql } from './task-followed.ts';

type TaskReader = Pick<HausDatabase, 'select'>;

/**
 * Tasks on one Server matching `where`, oldest first, as the contract shapes
 * them. With a `viewer`, a DM origin shows only to a reader of that DM
 * (specs/tasks.md, "The Task target"), and `followed` is that reader's;
 * without one it is false.
 */
export async function readTasks(
    db: TaskReader,
    input: { serverId: string; viewer?: TaskActor; where?: SQL }
): Promise<Task[]> {
    const rows = await db
        .select({
            activity: taskActivitySql,
            followed: taskFollowedSql(input.viewer),
            lastActivityAt: chatsTable.lastActivityAt,
            task: tasksTable,
        })
        .from(tasksTable)
        .leftJoin(
            chatsTable,
            and(eq(chatsTable.serverId, tasksTable.serverId), eq(chatsTable.id, tasksTable.chatId))
        )
        .where(and(eq(tasksTable.serverId, input.serverId), input.where))
        .orderBy(asc(tasksTable.createdAt), asc(tasksTable.id));
    const tasks = rows.map(({ task, ...reading }) => toTask(task, reading));
    return input.viewer ? await withVisibleOrigins(db, input.viewer, tasks) : tasks;
}

export async function readTask(
    db: TaskReader,
    serverId: string,
    taskId: string,
    viewer?: TaskActor
): Promise<Task> {
    const [task] = await readTasks(db, {
        serverId,
        where: eq(tasksTable.id, taskId),
        ...(viewer ? { viewer } : {}),
    });
    if (!task) {
        throw new TaskNotFoundError();
    }
    return task;
}

/** Locks one Task row for a write; every mutation checks `expectedVersion` against it. */
export async function lockTask(tx: TaskReader, serverId: string, taskId: string) {
    const [task] = await tx
        .select()
        .from(tasksTable)
        .where(and(eq(tasksTable.serverId, serverId), eq(tasksTable.id, taskId)))
        .for('update')
        .limit(1);
    if (!task) {
        throw new TaskNotFoundError();
    }
    return task;
}

export type LockedTask = Awaited<ReturnType<typeof lockTask>>;

/** Clears each DM origin `viewer` cannot read; a Channel origin shows to everyone. */
async function withVisibleOrigins(
    db: TaskReader,
    viewer: TaskActor,
    tasks: Task[]
): Promise<Task[]> {
    const serverId = tasks[0]?.serverId;
    const originChatIds = [
        ...new Set(tasks.flatMap(({ origin }) => (origin ? [origin.chatId] : []))),
    ];
    if (!serverId || originChatIds.length === 0) {
        return tasks;
    }
    const hidden = await db
        .select({ id: chatsTable.id })
        .from(chatsTable)
        .where(
            and(
                eq(chatsTable.serverId, serverId),
                inArray(chatsTable.id, originChatIds),
                eq(chatsTable.kind, 'dm'),
                not(actorVisibleChats(viewer))
            )
        );
    const hiddenIds = new Set(hidden.map(({ id }) => id));
    return tasks.map((task) =>
        task.origin && hiddenIds.has(task.origin.chatId) ? { ...task, origin: null } : task
    );
}

function toTask(
    task: typeof tasksTable.$inferSelect,
    {
        lastActivityAt,
        ...reading
    }: { activity: TaskActivity; followed: boolean; lastActivityAt: Date | null }
) {
    return {
        ...reading,
        agentId: task.agentId,
        archivedAt: task.archivedAt?.toISOString() ?? null,
        captainId: task.captainId,
        chatId: task.chatId,
        computerId: task.computerId,
        createdAt: task.createdAt.toISOString(),
        createdBy: actorFromColumns(task.createdByUserId, task.createdByAgentId),
        description: task.description,
        id: task.id,
        lastActivityAt: lastActivityAt?.toISOString() ?? null,
        model: task.model,
        origin:
            task.originChatId && task.originMessageId
                ? { chatId: task.originChatId, messageId: task.originMessageId }
                : null,
        projectId: task.projectId,
        serverId: task.serverId,
        shortId: task.shortId,
        title: task.title,
        titleCustom: task.titleCustom,
        updatedAt: task.updatedAt.toISOString(),
        version: task.version,
    };
}
