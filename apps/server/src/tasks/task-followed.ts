import { sql } from 'drizzle-orm';
import { tasksTable } from '../postgres/schema.ts';
import type { TaskActor } from './task-actor.ts';

export function taskFollowedSql(reader: TaskActor | undefined) {
    if (!reader) {
        return sql<boolean>`false`;
    }
    if (reader.kind === 'agent') {
        return sql<boolean>`exists (
            select 1 from agent_task_follows follow
            where follow.server_id = ${tasksTable.serverId}
                and follow.task_chat_id = ${tasksTable.chatId}
                and follow.agent_id = ${reader.agentId}
                and follow.followed
        )`;
    }
    return sql<boolean>`exists (
        select 1 from task_follows follow
        where follow.server_id = ${tasksTable.serverId}
            and follow.task_chat_id = ${tasksTable.chatId}
            and follow.user_id = ${reader.userId}
            and follow.followed
    )`;
}
