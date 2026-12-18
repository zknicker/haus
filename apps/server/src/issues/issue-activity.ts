import { type IssueActor, issueActivitySchema, taskBriefNonce } from '@haus/api';
import { sql } from 'drizzle-orm';
import { visibleChats } from '../chats/chat-visibility.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { idlePickupPrefix } from './idle-issue-pickup.ts';
import { requireIssueActor } from './issue-actor.ts';

export async function listIssueActivity(
    db: HausDatabase,
    actor: Extract<IssueActor, { kind: 'user' }>,
    serverId: string
) {
    await requireIssueActor(db, serverId, actor);
    const rows = await db.execute(sql`
        with actions as (
            select e.issue_id, e.id, e.created_at, e.actor_agent_id as agent_id,
                e.actor_task_id as crew_id,
                case when e.kind = 'state_changed' then 'move' else 'start' end as kind,
                e.change->>'to' as lane, e.change->'to'->>'taskId' as task_id,
                null::text as reason, null::timestamptz as next_check
            from issue_events e where e.server_id = ${serverId}
              and (e.kind = 'state_changed' or
                  (e.kind = 'assignee_changed' and e.task_started))
              and (e.actor_agent_id is not null or e.actor_task_id is not null)
            union all
            select split_part(b.dedupe_key, ':', 2), b.id, b.served_at, b.agent_id,
                null, 'pickup', null, null, null, null
            from agent_inbox b where b.server_id = ${serverId}
              and b.source = 'issue_assignment' and b.dedupe_key like ${idlePickupPrefix + '%'}
              and b.served_at is not null and b.undelivered_reason is null
            union all
            select w.issue_id, 'wait:' || w.issue_id, w.updated_at, w.owner_agent_id,
                w.owner_task_id, 'wait', null, null, w.reason, w.next_check_at
            from issue_waits w where w.server_id = ${serverId}
        ), latest as (
            select distinct on (issue_id) a.*, coalesce(a.agent_id, crew.captain_id) as captain
            from actions a
            left join tasks crew on crew.id = a.crew_id and crew.server_id = ${serverId}
            where coalesce(a.agent_id, crew.captain_id) is not null
            order by issue_id, a.created_at desc, (a.kind = 'start') desc, a.id desc
        )
        select a.id, a.kind, a.captain as "agentId", a.crew_id is not null as "byCrew",
            k.key || '-' || i.number as code, i.title,
            to_char(a.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "createdAt",
            a.lane as "to", a.reason,
            to_char(a.next_check at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "nextCheckAt",
            json_build_object('shortId', t.short_id, 'title', t.title, 'brief', m.content) as task
        from latest a
        join issues i on i.id = a.issue_id and i.server_id = ${serverId}
        join task_keys k on k.id = i.key_id and k.server_id = i.server_id
        left join tasks t on t.id = a.task_id and t.server_id = i.server_id
        left join chats on chats.server_id = t.server_id and chats.id = t.chat_id
        left join chat_messages m on m.server_id = t.server_id and m.chat_id = t.chat_id
            and m.nonce = ${taskBriefNonce('')} || t.id and m.author_agent_id = t.created_by_agent_id
        where a.kind <> 'start' or (t.id is not null and ${visibleChats(actor.userId)})
        order by a.created_at desc, a.id desc limit 5
    `);
    return issueActivitySchema.array().parse(rows);
}
