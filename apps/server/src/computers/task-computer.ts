import { and, eq } from 'drizzle-orm';
import { requireChatAccess } from '../chats/chat-access.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { computersTable, tasksTable } from '../postgres/schema.ts';
import { canSeeChat } from '../realtime/chat-visibility.ts';
import type { RealtimeAccess } from '../realtime/subscription.ts';
import { memberTaskActor, requireTaskActor } from '../tasks/task-actor.ts';
import { TaskNotFoundError } from '../tasks/task-errors.ts';
import type { HausUser } from '../users/haus-user.ts';
import { computerNameSql } from './computer-name.ts';

type Reader = Pick<HausDatabase, 'select'>;

interface TaskScope {
    serverId: string;
    taskId: string;
}

export async function readTaskComputer(db: Reader, member: HausUser | null, input: TaskScope) {
    const { serverId, taskId } = input;
    const actor = memberTaskActor(member);
    await requireTaskActor(db, serverId, actor);
    const [task] = await db
        .select({
            agentId: tasksTable.agentId,
            attachedByUserId: computersTable.attachedByUserId,
            chatId: tasksTable.chatId,
            computerId: tasksTable.computerId,
            computerName: computerNameSql,
            repo: tasksTable.repo,
        })
        .from(tasksTable)
        .leftJoin(
            computersTable,
            and(
                eq(computersTable.serverId, tasksTable.serverId),
                eq(computersTable.id, tasksTable.computerId)
            )
        )
        .where(and(eq(tasksTable.serverId, serverId), eq(tasksTable.id, taskId)))
        .limit(1);
    if (!task?.chatId) {
        throw new TaskNotFoundError();
    }
    const { agentId, attachedByUserId, chatId, computerId, computerName, repo } = task;
    await requireChatAccess(db, member, { chatId, serverId });
    return {
        agentId,
        canOpen: attachedByUserId === actor.userId,
        chatId,
        computerId,
        computerName: computerName ?? 'This Computer',
        repo,
    };
}

export async function canSeeTask(access: RealtimeAccess, { serverId, taskId }: TaskScope) {
    const [task] = await access.db
        .select({ chatId: tasksTable.chatId })
        .from(tasksTable)
        .where(and(eq(tasksTable.serverId, serverId), eq(tasksTable.id, taskId)))
        .limit(1);
    return task?.chatId ? await canSeeChat(access, { chatId: task.chatId, serverId }) : false;
}
