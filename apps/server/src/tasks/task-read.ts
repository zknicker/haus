import type { Task, TaskActivity } from '@haus/api';
import { and, asc, eq, inArray, not, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { HausDatabase } from '../postgres/connection.ts';
import { chatsTable, tasksTable } from '../postgres/schema.ts';
import { actorVisibleChats } from './actor-visible-chats.ts';
import { taskActivitySql } from './task-activity.ts';
import { actorFromColumns, type TaskActor } from './task-actor.ts';
import { TaskNotFoundError } from './task-errors.ts';
import { taskFollowedSql } from './task-followed.ts';

type TaskReader = Pick<HausDatabase, 'select'>;

export async function readTasks(
    db: TaskReader,
    input: { serverId: string; viewer?: TaskActor; where?: SQL }
) {
    const parent = alias(tasksTable, 'parent_task');
    const rows = await db
        .select({
            activity: taskActivitySql,
            followed: taskFollowedSql(input.viewer),
            lastActivityAt: chatsTable.lastActivityAt,
            parentTask: {
                id: parent.id,
                shortId: parent.shortId,
                title: parent.title,
                originSequence: sql<number | null>`(
                    select message.sequence from chat_messages message
                    where message.server_id = ${parent.serverId}
                        and message.chat_id = ${parent.chatId}
                        and message.id = ${tasksTable.originMessageId}
                )`,
            },
            task: tasksTable,
        })
        .from(tasksTable)
        .leftJoin(
            parent,
            and(
                eq(parent.serverId, tasksTable.serverId),
                eq(parent.agentId, tasksTable.createdByAgentId)
            )
        )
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
) {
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

async function withVisibleOrigins(db: TaskReader, viewer: TaskActor, tasks: Task[]) {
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
                inArray(chatsTable.kind, ['dm', 'captain']),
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
    }: {
        activity: TaskActivity;
        followed: boolean;
        lastActivityAt: Date | null;
        parentTask: Task['parentTask'];
    }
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
