import { type SQL, sql } from 'drizzle-orm';
import type { AdventFactStats } from '../fact-stats.ts';
import { type AdventScope, memberAgents } from '../year-scope.ts';
import type { MessageColumns } from './message-columns.ts';
import { type AdventReader, readRow } from './read-row.ts';

export const agentMentionPattern = '\\(agent://([A-Za-z0-9_-]+)\\)';

export const thanksPattern =
    '\\m(thanks|thank you|thank u|thankyou|thx|ty|tysm|tyvm|cheers|much appreciated|appreciate it)\\M';

export function addressedCte(scope: AdventScope): SQL {
    return sql`addressed as materialized (
        select source.id as message_id, room.captain_agent_id as agent_id,
            source.content ~* ${thanksPattern} as thanked
        from mine source
        join chats room on room.server_id = ${scope.serverId} and room.id = source.room_id
        where room.captain_agent_id is not null
        union
        select source.id as message_id, mention[1] as agent_id,
            source.content ~* ${thanksPattern} as thanked
        from mine source
        cross join lateral regexp_matches(source.content, ${agentMentionPattern}, 'g') as mention
    )`;
}

export const agentColumns: MessageColumns<'agents-at-table' | 'most-thanked-agent'> = {
    'agents-at-table': (scope) => sql`(
        select json_build_object('count', count(distinct agent.id)::int)
        from addressed
        join agents agent on agent.server_id = ${scope.serverId} and agent.id = addressed.agent_id
        having count(distinct agent.id) > 0
    )`,
    'most-thanked-agent': (scope) => sql`(
        select json_build_object('name', agent.display_name, 'count', count(*)::int)
        from addressed
        join agents agent on agent.server_id = ${scope.serverId} and agent.id = addressed.agent_id
        where addressed.thanked
        group by agent.id, agent.display_name
        order by count(*) desc, agent.display_name asc
        limit 1
    )`,
};

export async function readTokensUsed(
    db: AdventReader,
    scope: AdventScope
): Promise<AdventFactStats['tokens-used'] | null> {
    const row = await readRow<{ tokens: number }>(
        db,
        sql`
            with member_agents as (${memberAgents(scope)})
            select coalesce(sum(usage.total_tokens), 0)::float8 as tokens
            from agent_token_usage_daily usage
            join member_agents on member_agents.id = usage.agent_id
            where ${usageInYear(scope)}
        `
    );
    return row && row.tokens > 0 ? row : null;
}

export async function readHardestWorker(
    db: AdventReader,
    scope: AdventScope
): Promise<AdventFactStats['hardest-worker'] | null> {
    return await readRow(
        db,
        sql`
            with member_agents as (${memberAgents(scope)})
            select member_agents.display_name as name, sum(usage.turn_count)::int as turns
            from agent_token_usage_daily usage
            join member_agents on member_agents.id = usage.agent_id
            where ${usageInYear(scope)}
            group by member_agents.id, member_agents.display_name
            having sum(usage.turn_count) > 0
            order by turns desc, name asc
            limit 1
        `
    );
}

function usageInYear(scope: AdventScope) {
    return sql`usage.server_id = ${scope.serverId}
        and usage.date >= make_date(${scope.year}::int, 1, 1)
        and usage.date < make_date(${scope.year + 1}::int, 1, 1)`;
}
