import { sql } from 'drizzle-orm';
import { chatsTable } from '../postgres/schema.ts';

export function visibleChats(userId: string) {
    return sql`(
        (
            ${chatsTable.kind} = 'dm'
            and (
                (
                    ${chatsTable.dmMemberOneUserId} = ${userId}
                    and exists (
                        select 1 from server_memberships membership
                        where membership.server_id = ${chatsTable.serverId}
                            and membership.user_id = ${userId}
                            and membership.stint = ${chatsTable.dmMemberOneStint}
                    )
                )
                or (
                    ${chatsTable.dmMemberTwoUserId} = ${userId}
                    and exists (
                        select 1 from server_memberships membership
                        where membership.server_id = ${chatsTable.serverId}
                            and membership.user_id = ${userId}
                            and membership.stint = ${chatsTable.dmMemberTwoStint}
                    )
                )
            )
        )
        or exists (
            select 1
            from channel_participants participant
            where participant.server_id = ${chatsTable.serverId}
                and participant.chat_id = ${chatsTable.id}
                and participant.user_id = ${userId}
        )
        or ${chatsTable.kind} = 'captain'
        or (
            ${chatsTable.kind} = 'task'
            and exists (
                select 1
                from tasks project_task
                join chats project
                    on project.server_id = project_task.server_id
                    and project.id = project_task.project_id
                join channel_participants project_participant
                    on project_participant.server_id = project.server_id
                    and project_participant.chat_id = project.id
                    and project_participant.user_id = ${userId}
                where project_task.server_id = ${chatsTable.serverId}
                    and project_task.chat_id = ${chatsTable.id}
                    and project.deleted_at is null
            )
        )
    )`;
}
