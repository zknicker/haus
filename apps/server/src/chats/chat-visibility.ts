import { sql } from 'drizzle-orm';
import { chatsTable } from '../postgres/schema.ts';
import { taskProjectLive } from '../tasks/task-chat-project.ts';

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
        or (
            ${chatsTable.kind} in ('captain', 'channel', 'task')
            and exists (
                select 1 from server_memberships membership
                where membership.server_id = ${chatsTable.serverId}
                    and membership.user_id = ${userId}
                    and membership.revoked_at is null
            )
            and ${taskProjectLive}
        )
    )`;
}

export function followedChats(userId: string) {
    return sql`(
        ${chatsTable.kind} not in ('captain', 'channel')
        or (
            ${chatsTable.kind} = 'captain'
            and exists (
                select 1
                from captain_chat_members captain_member
                where captain_member.server_id = ${chatsTable.serverId}
                    and captain_member.chat_id = ${chatsTable.id}
                    and captain_member.user_id = ${userId}
                    and captain_member.subscribed
            )
        )
        or (
            ${chatsTable.kind} = 'channel'
            and exists (
                select 1
                from channel_members channel_member
                where channel_member.server_id = ${chatsTable.serverId}
                    and channel_member.chat_id = ${chatsTable.id}
                    and channel_member.user_id = ${userId}
            )
        )
    )`;
}
