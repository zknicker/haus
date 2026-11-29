import type { TaskActivity } from '@haus/api';
import { type SQL, sql } from 'drizzle-orm';
import { tasksTable } from '../postgres/schema.ts';
import type { TaskActor } from './task-actor.ts';

export const taskAwaitsPersonSql = taskAwaitsSql(sql`cardinality(asked.mentioned_user_ids) > 0`);

export function taskNeedsReaderSql(reader: TaskActor | undefined) {
    return reader?.kind === 'user'
        ? taskAwaitsSql(sql`${reader.userId} = any(asked.mentioned_user_ids)`)
        : sql<boolean>`false`;
}

export const taskActivitySql = sql<TaskActivity>`case
    when ${tasksTable.agentId} is null then 'idle'
    when exists (
        select 1 from agent_delivery delivery
        where delivery.agent_id = ${tasksTable.agentId} and delivery.active_run_id is not null
    ) then 'working'
    when exists (
        select 1 from agent_delivery delivery
        where delivery.agent_id = ${tasksTable.agentId}
            and delivery.consecutive_failures > 0
            and (delivery.paused_at is not null or delivery.retry_after > now())
    ) and not ${taskAwaitsPersonSql} then 'failed'
    when exists (
        select 1 from agent_inbox item
        where item.agent_id = ${tasksTable.agentId} and item.state = 'queued' and item.run_id is null
    ) then case
        when exists (
            select 1 from computers machine
            where machine.server_id = ${tasksTable.serverId}
                and machine.id = ${tasksTable.computerId}
                and machine.health <> 'offline'
        ) then 'working'
        else 'waiting'
    end
    when ${taskAwaitsPersonSql} then 'waiting'
    when exists (
        select 1 from agent_delivery delivery
        where delivery.agent_id = ${tasksTable.agentId} and delivery.consecutive_failures > 0
    ) then 'failed'
    else 'idle'
end`;

function taskAwaitsSql(asks: SQL) {
    return sql<boolean>`exists (
    select 1
    from chat_messages asked
    where asked.server_id = ${tasksTable.serverId}
        and asked.chat_id = ${tasksTable.chatId}
        and asked.author_agent_id = ${tasksTable.agentId}
        and ${asks}
        and not exists (
            select 1 from chat_messages newer
            where newer.server_id = asked.server_id
                and newer.chat_id = asked.chat_id
                and newer.sequence > asked.sequence
                and (newer.author_user_id is not null or newer.author_agent_id = asked.author_agent_id)
        )
)`;
}
