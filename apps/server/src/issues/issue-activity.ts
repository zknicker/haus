import { type IssueActor, issueActivitySchema, taskBriefNonce } from '@haus/api';
import { sql } from 'drizzle-orm';
import { visibleChats } from '../chats/chat-visibility.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { idlePickupPrefix } from './idle-issue-pickup.ts';
import { requireIssueActor } from './issue-actor.ts';
import { issueAssignmentKeyPrefix } from './issue-inbox.ts';
import { issueWaitWakePrefix } from './issue-wait-reminders.ts';

export async function listIssueActivity(
    db: HausDatabase,
    actor: Extract<IssueActor, { kind: 'user' }>,
    serverId: string
) {
    await requireIssueActor(db, serverId, actor);
    const rows = await db.execute(sql`
        with pauses as (
            select w.issue_id, 'wait:' || coalesce(w.reminder_id, w.issue_id) as id,
                w.updated_at as created_at, w.owner_agent_id as agent_id, w.owner_task_id as crew_id,
                w.reason, w.next_check_at, w.reminder_id, null::text as answer_id
            from issue_waits w where w.server_id = ${serverId}
            union all
            select e.issue_id, e.id, e.created_at, e.actor_agent_id, e.actor_task_id,
                e.change->>'reason', (e.change->>'nextCheckAt')::timestamptz,
                e.change->>'reminderId', e.change->>'answerMessageId'
            from issue_events e where e.server_id = ${serverId} and e.kind = 'wait_started'
        ), receipts as (
            select split_part(b.dedupe_key, ':', 2) as issue_id, b.id, b.served_at, b.agent_id,
                case when b.source = 'issue_assignment' then 'pickup' else 'resume' end as kind
            from agent_inbox b where b.server_id = ${serverId}
              and b.served_at is not null and b.undelivered_reason is null
              and ((b.source = 'issue_assignment' and (b.dedupe_key like ${idlePickupPrefix + '%'}
                    or b.dedupe_key like ${issueAssignmentKeyPrefix + '%'}))
                or (b.source = 'issue_event' and b.dedupe_key like ${issueWaitWakePrefix + '%'}))
            union all
            select p.issue_id, b.id, b.served_at, b.agent_id, 'resume'
            from pauses p
            left join tasks owner on owner.server_id = ${serverId} and owner.id = p.crew_id
            left join reminder_fires f on f.server_id = ${serverId} and f.reminder_id = p.reminder_id
            join agent_inbox b on b.server_id = ${serverId}
                and b.agent_id = coalesce(p.agent_id, owner.agent_id)
                and ((b.source = 'reminder' and b.dedupe_key = f.id) or b.dedupe_key = p.answer_id)
                and b.served_at is not null and b.undelivered_reason is null
        ), changes as (
            select e.issue_id, e.id, e.created_at, e.actor_agent_id as agent_id,
                e.actor_task_id as crew_id, e.kind, e.change->>'to' as lane, e.task_started,
                coalesce(e.change->'to'->>'taskId', e.change->>'taskId') as task_id
            from issue_events e where e.server_id = ${serverId}
              and (e.kind in ('state_changed', 'linked') or e.task_started)
              and (e.actor_agent_id is not null or e.actor_task_id is not null)
        ), task_links as (
            select *, lag(task_started) over (
                partition by issue_id, task_id order by created_at, id
            ) as linked_at_start
            from changes where task_id is not null
        ), actions as (
            select issue_id, id, created_at, agent_id, crew_id, 'move' as kind, lane, task_id,
                null::text as reason, null::timestamptz as next_check
            from changes where kind = 'state_changed'
            union all
            select issue_id, id, created_at, agent_id, crew_id,
                case when task_started then 'start' else 'link' end, null, task_id, null, null
            from task_links where linked_at_start is not true
            union all
            select r.issue_id, r.id, r.served_at, case when t.id is null then r.agent_id end,
                t.id, r.kind, null, null, null, null
            from receipts r left join tasks t on t.server_id = ${serverId} and t.agent_id = r.agent_id
            union all
            select issue_id, id, created_at, agent_id, crew_id, 'wait', null, null, reason, next_check_at
            from pauses
        )
        select a.id, a.kind, coalesce(a.agent_id, crew.captain_id) as "agentId", a.crew_id is not null as "byCrew",
            k.key || '-' || i.number as code, i.title,
            to_char(a.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "createdAt",
            a.lane as "to", a.reason,
            to_char(a.next_check at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "nextCheckAt",
            json_build_object('shortId', t.short_id, 'title', t.title, 'brief', m.content) as task
        from actions a
        left join tasks crew on crew.id = a.crew_id and crew.server_id = ${serverId}
        join issues i on i.id = a.issue_id and i.server_id = ${serverId}
        join task_keys k on k.id = i.key_id and k.server_id = i.server_id
        left join tasks t on t.id = a.task_id and t.server_id = i.server_id
        left join chats on chats.server_id = t.server_id and chats.id = t.chat_id
        left join chat_messages m on m.server_id = t.server_id and m.chat_id = t.chat_id
            and m.nonce = ${taskBriefNonce('')} || t.id and m.author_agent_id = t.created_by_agent_id
        where coalesce(a.agent_id, crew.captain_id) is not null
          and (a.kind not in ('start','link') or (t.id is not null and ${visibleChats(actor.userId)}))
        order by a.created_at desc, a.id desc limit 10
    `);
    return issueActivitySchema.array().parse(rows);
}
