import type { Task, TaskActor, TaskDetail } from '@haus/api';
import { and, eq } from 'drizzle-orm';
import { pullRequestKey, readPullRequestReadings } from '../github/pull-request-readings.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    agentDeliveryTable,
    chatsTable,
    taskPullRequestsTable,
    tasksTable,
} from '../postgres/schema.ts';
import { taskUnreadCount } from './task-unread.ts';

type Reader = Pick<HausDatabase, 'select'>;

export async function readTaskPlaceDetail(db: Reader, actor: TaskActor, task: Task) {
    return {
        activeRunId: await readActiveRunId(db, task),
        pullRequests: await readAttachedPullRequests(db, task),
        repo: await readTaskRepo(db, task),
        unreadCount: await readUnreadCount(db, actor, task),
    } satisfies Pick<TaskDetail, 'activeRunId' | 'pullRequests' | 'repo' | 'unreadCount'>;
}

async function readTaskRepo(db: Reader, task: Task) {
    const [row] = await db
        .select({ name: tasksTable.repo, ref: tasksTable.repoRef })
        .from(tasksTable)
        .where(and(eq(tasksTable.serverId, task.serverId), eq(tasksTable.id, task.id)))
        .limit(1);
    return row?.name ? { name: row.name, ref: row.ref } : null;
}

async function readActiveRunId(db: Reader, task: Task) {
    if (!task.agentId) {
        return null;
    }
    const [delivery] = await db
        .select({ activeRunId: agentDeliveryTable.activeRunId })
        .from(agentDeliveryTable)
        .where(
            and(
                eq(agentDeliveryTable.serverId, task.serverId),
                eq(agentDeliveryTable.agentId, task.agentId)
            )
        )
        .limit(1);
    return delivery?.activeRunId ?? null;
}

async function readAttachedPullRequests(db: Reader, task: Task) {
    const attached = await db
        .select({
            number: taskPullRequestsTable.number,
            repository: taskPullRequestsTable.repository,
        })
        .from(taskPullRequestsTable)
        .where(
            and(
                eq(taskPullRequestsTable.serverId, task.serverId),
                eq(taskPullRequestsTable.taskId, task.id)
            )
        )
        .orderBy(taskPullRequestsTable.createdAt);
    const readings = await readPullRequestReadings(db, task.serverId, attached);
    return attached.flatMap((key) => {
        const reading = readings.get(pullRequestKey(key));
        return reading ? [reading] : [];
    });
}

async function readUnreadCount(db: Reader, actor: TaskActor, task: Task) {
    const { chatId } = task;
    if (!(chatId && task.followed) || actor.kind === 'agent') {
        return 0;
    }
    const [chat] = await db
        .select({ unreadCount: taskUnreadCount(actor.userId) })
        .from(chatsTable)
        .where(and(eq(chatsTable.serverId, task.serverId), eq(chatsTable.id, chatId)))
        .limit(1);
    return chat?.unreadCount ?? 0;
}
