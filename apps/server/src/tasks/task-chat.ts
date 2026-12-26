import { formatTaskTarget } from '@haus/api';
import { and, eq, inArray } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { tasksTable } from '../postgres/schema.ts';

type TaskChatReader = Pick<HausDatabase, 'select'>;

export interface TaskChatRow {
    archivedAt: Date | null;
    chatId: string;
    projectId: string;
    serverId: string;
    shortId: string;
    taskId: string;
    version: number;
}

export async function findTaskByChatId(
    db: TaskChatReader,
    input: { chatId: string; serverId: string }
) {
    const [row] = await db
        .select({
            archivedAt: tasksTable.archivedAt,
            chatId: tasksTable.chatId,
            projectId: tasksTable.projectId,
            serverId: tasksTable.serverId,
            shortId: tasksTable.shortId,
            taskId: tasksTable.id,
            version: tasksTable.version,
        })
        .from(tasksTable)
        .where(and(eq(tasksTable.serverId, input.serverId), eq(tasksTable.chatId, input.chatId)))
        .limit(1);
    if (!row?.chatId) {
        return null;
    }
    return { ...row, chatId: row.chatId } satisfies TaskChatRow | null;
}

export async function listProjectTaskChatIds(
    db: TaskChatReader,
    input: { projectIds: readonly string[]; serverId: string }
) {
    const tasks = await db
        .select({ chatId: tasksTable.chatId })
        .from(tasksTable)
        .where(
            and(
                eq(tasksTable.serverId, input.serverId),
                inArray(tasksTable.projectId, [...input.projectIds])
            )
        );
    return tasks.flatMap(({ chatId }) => (chatId ? [chatId] : []));
}

export async function taskTargetForChat(
    db: TaskChatReader,
    input: { chatId: string; serverId: string }
) {
    const task = await findTaskByChatId(db, input);
    return task ? formatTaskTarget(task.shortId) : null;
}
