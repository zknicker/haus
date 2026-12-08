import { type SQL, sql } from 'drizzle-orm';

export interface AdventScope {
    serverId: string;
    timeZone: string;
    userId: string;
    year: number;
}

export function yearStart(scope: AdventScope): SQL {
    return sql`make_timestamptz(${scope.year}::int, 1, 1, 0, 0, 0, ${scope.timeZone}::text)`;
}

export function yearEnd(scope: AdventScope): SQL {
    return sql`make_timestamptz(${scope.year + 1}::int, 1, 1, 0, 0, 0, ${scope.timeZone}::text)`;
}

export function inYear(scope: AdventScope, column: SQL): SQL {
    return sql`${column} >= ${yearStart(scope)} and ${column} < ${yearEnd(scope)}`;
}

export function readableChat(scope: AdventScope, alias: string): SQL {
    const chat = sql.raw(alias);
    return sql`(
        ${chat}.deleted_at is null
        and (
            ${chat}.kind in ('channel', 'captain')
            or (${chat}.kind = 'dm' and ${dmSide(scope, chat)})
        )
    )`;
}

export function memberMessages(scope: AdventScope, options: { content?: boolean } = {}): SQL {
    const content = options.content ? sql`, message.content` : sql``;
    return sql`
        select
            message.id,
            message.chat_id,
            message.sequence,
            message.created_at,
            message.created_at at time zone ${scope.timeZone}::text as local_at,
            chat.kind,
            chat.id as room_id,
            coalesce(message.reply_root_message_id, message.id) as conversation_id
            ${content}
        from chats chat
        cross join lateral (
            select m.id, m.chat_id, m.sequence, m.created_at, m.content, m.reply_root_message_id
            from chat_messages m
            where m.server_id = chat.server_id
              and m.chat_id = chat.id
              and m.author_user_id = ${scope.userId}
              and ${inYear(scope, sql`m.created_at`)}
            -- A fence: without it the planner flattens the lateral into a hash
            -- join over a scan of every message in the Server.
            offset 0
        ) message
        where chat.server_id = ${scope.serverId}
          and ${readableChat(scope, 'chat')}
    `;
}

function dmSide(scope: AdventScope, chat: SQL): SQL {
    return sql`(${chat}.dm_member_one_user_id = ${scope.userId} or ${chat}.dm_member_two_user_id = ${scope.userId})`;
}

export function memberAgents(scope: AdventScope): SQL {
    return sql`
        select agent.id, agent.display_name
        from agents agent
        where agent.server_id = ${scope.serverId}
          and (
              agent.created_by_user_id = ${scope.userId}
              or exists (
                  select 1
                  from captain_chat_members member
                  join chats captain_chat
                    on captain_chat.server_id = member.server_id
                    and captain_chat.id = member.chat_id
                  where member.server_id = agent.server_id
                    and member.user_id = ${scope.userId}
                    and captain_chat.captain_agent_id = agent.id
              )
          )
    `;
}

export function personName(userColumn: SQL, scope: AdventScope): SQL {
    return sql`(
        select coalesce(person.display_name, membership.handle)
        from users person
        left join server_memberships membership
            on membership.server_id = ${scope.serverId} and membership.user_id = person.id
        where person.id = ${userColumn}
    )`;
}
