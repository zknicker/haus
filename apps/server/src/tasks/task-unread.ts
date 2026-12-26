import { sql } from 'drizzle-orm';
import { listedChats } from '../chats/chat-unread.ts';
import { chatMessagesTable, chatsTable, tasksTable } from '../postgres/schema.ts';

export function taskUnreadCount(userId: string) {
    return sql<number>`(select count(*)::integer ${countedMessages(userId)})`;
}

export function taskNewestCountedMessageIds(userId: string, limit: number) {
    return sql<string[]>`array(
        select reply.id ${countedMessages(userId)} order by reply.sequence desc limit ${limit}
    )`;
}

export function taskCountedMessage(userId: string) {
    return sql`exists (
        select 1 ${countedMessages(userId)} and reply.id = ${chatMessagesTable.id}
    )`;
}

export function unreadTasks(userId: string) {
    return sql`(
        ${chatsTable.kind} = 'task'
        and ${chatsTable.deletedAt} is null
        and (${chatsTable.serverId}, ${chatsTable.id}) in (
            select project_task.server_id, project_task.chat_id
            from "chats"
            join tasks project_task
                on project_task.server_id = "chats"."server_id"
                and project_task.project_id = "chats"."id"
                and project_task.chat_id is not null
            where ${listedChats(userId, 'active')}
        )
        and ${taskUnreadCount(userId)} > 0
    )`;
}

function countedMessages(userId: string) {
    return sql`
        from chat_messages reply
        left join chat_reads task_read
            on task_read.server_id = reply.server_id
            and task_read.chat_id = reply.chat_id
            and task_read.reader_user_id = ${userId}
        left join task_follows follow
            on follow.server_id = reply.server_id
            and follow.task_chat_id = reply.chat_id
            and follow.user_id = ${userId}
        where reply.server_id = ${chatsTable.serverId}
            and reply.chat_id = ${chatsTable.id}
            and exists (
                select 1 from ${tasksTable}
                where ${tasksTable.serverId} = ${chatsTable.serverId}
                    and ${tasksTable.chatId} = ${chatsTable.id}
                    and ${tasksTable.archivedAt} is null
            )
            and (reply.author_user_id is null or reply.author_user_id <> ${userId})
            and reply.sequence > coalesce(task_read.sequence, 0)
            and (
                (follow.followed is true and not reply.progress)
                or reply.mentioned_user_ids @> array[${userId}]::text[]
            )
    `;
}
