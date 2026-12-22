import { and, eq } from 'drizzle-orm';
import { requireChatAccess, requireChatWriteAccess } from '../chats/chat-access.ts';
import { computerNameSql } from '../computers/computer-name.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { computersTable, tasksTable } from '../postgres/schema.ts';
import { canSeeChat } from '../realtime/chat-visibility.ts';
import type { RealtimeAccess } from '../realtime/subscription.ts';
import { memberTaskActor, requireTaskActor } from '../tasks/task-actor.ts';
import { TaskNotFoundError } from '../tasks/task-errors.ts';
import type { HausUser } from '../users/haus-user.ts';
import { TaskWorkspaceRefusalError } from './workspace-errors.ts';

type Reader = Pick<HausDatabase, 'select'>;

export interface WorkspaceScope {
    serverId: string;
    taskId: string;
}

export async function readWorkspaceAccess(
    db: Reader,
    member: HausUser | null,
    input: WorkspaceScope
) {
    const actor = memberTaskActor(member);
    await requireTaskActor(db, input.serverId, actor);
    const [task] = await db
        .select({
            agentId: tasksTable.agentId,
            archivedAt: tasksTable.archivedAt,
            attachedByUserId: computersTable.attachedByUserId,
            chatId: tasksTable.chatId,
            computerId: tasksTable.computerId,
            computerName: computerNameSql,
            repository: tasksTable.repo,
        })
        .from(tasksTable)
        .leftJoin(
            computersTable,
            and(
                eq(computersTable.serverId, tasksTable.serverId),
                eq(computersTable.id, tasksTable.computerId)
            )
        )
        .where(and(eq(tasksTable.serverId, input.serverId), eq(tasksTable.id, input.taskId)))
        .limit(1);
    if (!task) {
        throw new TaskNotFoundError();
    }
    if (task.chatId === null) {
        throw new TaskWorkspaceRefusalError(
            'denied',
            'This Task has no chat, so its workspace cannot be opened.'
        );
    }
    const chat = await requireChatAccess(db, member, {
        chatId: task.chatId,
        serverId: input.serverId,
    });
    return {
        agentId: task.agentId,
        archived: task.archivedAt !== null,
        canOpen: task.attachedByUserId === actor.userId,
        canRun:
            task.archivedAt === null && chat.archivedAt === null && chat.parentArchivedAt === null,
        chatId: chat.id,
        computerId: task.computerId,
        computerName: task.computerName ?? 'This Computer',
        repository: task.repository,
        serverId: input.serverId,
        userId: actor.userId,
    };
}

export type WorkspaceAccess = Awaited<ReturnType<typeof readWorkspaceAccess>>;

export async function canSeeWorkspace(
    access: RealtimeAccess,
    { serverId, taskId }: WorkspaceScope
) {
    const [task] = await access.db
        .select({ chatId: tasksTable.chatId })
        .from(tasksTable)
        .where(and(eq(tasksTable.serverId, serverId), eq(tasksTable.id, taskId)))
        .limit(1);
    return task?.chatId ? await canSeeChat(access, { chatId: task.chatId, serverId }) : false;
}

export async function requireWorkspaceWriter(
    db: Reader,
    member: HausUser | null,
    input: WorkspaceScope
) {
    const access = await readWorkspaceAccess(db, member, input);
    await requireChatWriteAccess(db, member, {
        chatId: access.chatId,
        serverId: input.serverId,
    });
    return access;
}

export async function requireWorkspaceRunner(
    db: Reader,
    member: HausUser | null,
    input: WorkspaceScope
) {
    const access = await requireWorkspaceWriter(db, member, input);
    if (access.archived) {
        throw new TaskWorkspaceRefusalError(
            'archived',
            'This Task is archived. Send it a message to restore it first.'
        );
    }
    return access;
}

export async function requireWorkspaceOpener(
    db: Reader,
    member: HausUser | null,
    input: WorkspaceScope
) {
    const access = await readWorkspaceAccess(db, member, input);
    if (!access.canOpen) {
        throw new TaskWorkspaceRefusalError(
            'denied',
            `Only the person who attached ${access.computerName} can open folders on it.`
        );
    }
    return access;
}
