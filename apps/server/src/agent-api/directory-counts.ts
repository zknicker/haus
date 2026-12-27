import { and, count, eq, ilike, isNull } from 'drizzle-orm';
import type { ResolvedRunner } from '../computers/runner-credentials.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, serverMembershipsTable } from '../postgres/schema.ts';
import type { AgentDirectoryQuery } from './directory.ts';

export async function countDirectoryPeople(
    db: HausDatabase,
    runner: ResolvedRunner,
    input: AgentDirectoryQuery
) {
    return {
        agents: await countAgents(db, runner, input),
        humans: await countHumans(db, runner, input),
    };
}

async function countAgents(db: HausDatabase, runner: ResolvedRunner, input: AgentDirectoryQuery) {
    const [row] = await db
        .select({ total: count() })
        .from(agentsTable)
        .where(
            and(
                eq(agentsTable.serverId, runner.serverId),
                isNull(agentsTable.retiredAt),
                eq(agentsTable.kind, 'captain'),
                input.query ? ilike(agentsTable.handle, `%${escapeLike(input.query)}%`) : undefined
            )
        );
    return Number(row?.total ?? 0);
}

async function countHumans(db: HausDatabase, runner: ResolvedRunner, input: AgentDirectoryQuery) {
    const [row] = await db
        .select({ total: count() })
        .from(serverMembershipsTable)
        .where(
            and(
                eq(serverMembershipsTable.serverId, runner.serverId),
                isNull(serverMembershipsTable.revokedAt),
                input.query
                    ? ilike(serverMembershipsTable.handle, `%${escapeLike(input.query)}%`)
                    : undefined
            )
        );
    return Number(row?.total ?? 0);
}

function escapeLike(value: string) {
    return value.replaceAll(/[\\%_]/gu, '\\$&');
}
