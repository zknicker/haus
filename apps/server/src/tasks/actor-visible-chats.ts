import { type SQL, sql } from 'drizzle-orm';
import { visibleChats } from '../chats/chat-visibility.ts';
import { chatsTable } from '../postgres/schema.ts';
import type { TaskActor } from './task-actor.ts';

export function actorVisibleChats(actor: TaskActor): SQL {
    return actor.kind === 'user' ? visibleChats(actor.userId) : agentVisibleChats();
}

function agentVisibleChats(): SQL {
    return sql`(
        ${chatsTable.kind} = 'captain'
        or (${chatsTable.kind} = 'channel' and ${chatsTable.deletedAt} is null)
        or (
            ${chatsTable.kind} = 'task'
            and exists (
                select 1 from chats parent
                where parent.server_id = ${chatsTable.serverId}
                    and parent.id = ${chatsTable.parentChatId}
                    and parent.deleted_at is null
            )
        )
    )`;
}
