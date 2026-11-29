import type { Task, TaskActor, TaskDetail } from '@haus/api';
import { and, eq } from 'drizzle-orm';
import { pullRequestKey, readPullRequestReadings } from '../github/pull-request-readings.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { chatsTable, taskPullRequestsTable } from '../postgres/schema.ts';
import { taskUnreadCount } from './task-unread.ts';

type Reader = Pick<HausDatabase, 'select'>;

export async function readTaskPlaceDetail(
    db: Reader,
    actor: TaskActor,
    task: Task
): Promise<Pick<TaskDetail, 'pullRequests' | 'unreadCount'>> {
    return {
        pullRequests: await readAttachedPullRequests(db, task),
        unreadCount: await readUnreadCount(db, actor, task),
    };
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
