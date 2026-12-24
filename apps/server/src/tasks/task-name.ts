import type { Task } from '@haus/api';
import { and, eq, sql } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { tasksTable } from '../postgres/schema.ts';
import { publishRealtime } from '../realtime/topic.ts';
import { prepareTaskUpdatedEvent } from './task-events.ts';
import type { TaskTitleWriter } from './task-title-writer.ts';
import { autoTaskTitle } from './task-title.ts';

const shortTitleChars = 40;

export function needsTaskName(task: Pick<Task, 'title' | 'titleCustom'>, prompt: string) {
    return (
        !task.titleCustom &&
        prompt.trim().length > shortTitleChars &&
        task.title === autoTaskTitle(prompt)
    );
}

export async function nameTask(
    db: HausDatabase,
    write: TaskTitleWriter,
    task: Pick<Task, 'id' | 'serverId' | 'title'>,
    prompt: string
) {
    const title = await write(prompt);
    if (!title || title === task.title) {
        return;
    }
    const [named] = await db
        .update(tasksTable)
        .set({ title, updatedAt: sql`now()`, version: sql`${tasksTable.version} + 1` })
        .where(
            and(
                eq(tasksTable.serverId, task.serverId),
                eq(tasksTable.id, task.id),
                eq(tasksTable.titleCustom, false),
                eq(tasksTable.title, task.title)
            )
        )
        .returning({
            chatId: tasksTable.chatId,
            id: tasksTable.id,
            serverId: tasksTable.serverId,
            version: tasksTable.version,
        });
    if (named) {
        publishRealtime([prepareTaskUpdatedEvent(named)]);
    }
}
