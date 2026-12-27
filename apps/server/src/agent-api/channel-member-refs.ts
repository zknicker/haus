import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, serverMembershipsTable } from '../postgres/schema.ts';
import { stripAt } from './claim-row.ts';
import { AgentTargetError } from './resolve-target.ts';

const agentHandle = sql<string>`lower(${agentsTable.handle})`;
const personHandle = sql<string>`lower(${serverMembershipsTable.handle})`;

export async function resolveChannelMembers(
    db: Pick<HausDatabase, 'select' | 'selectDistinctOn'>,
    serverId: string,
    handles: readonly string[]
) {
    const wanted = [...new Set(handles.map((handle) => stripAt(handle).toLowerCase()))];
    if (wanted.length === 0) {
        return { agentIds: [], userIds: [] };
    }
    const people = await db
        .select({ handle: personHandle, id: serverMembershipsTable.userId })
        .from(serverMembershipsTable)
        .where(
            and(
                eq(serverMembershipsTable.serverId, serverId),
                inArray(personHandle, wanted),
                isNull(serverMembershipsTable.revokedAt)
            )
        );
    const agents = await db
        .selectDistinctOn([agentHandle], { handle: agentHandle, id: agentsTable.id })
        .from(agentsTable)
        .where(and(eq(agentsTable.serverId, serverId), inArray(agentHandle, wanted)))
        .orderBy(agentHandle, sql`${agentsTable.retiredAt} is not null`);
    const personOf = new Map(people.map(({ handle, id }) => [handle, id]));
    const agentOf = new Map(agents.map(({ handle, id }) => [handle, id]));
    const missing = wanted.filter((handle) => !(personOf.has(handle) || agentOf.has(handle)));
    if (missing.length > 0) {
        throw new AgentTargetError(
            `Nobody on this Server has the handle ${missing.map((handle) => `@${handle}`).join(' or ')}.`
        );
    }
    return {
        agentIds: wanted.flatMap((handle) =>
            personOf.has(handle) ? [] : (agentOf.get(handle) ?? [])
        ),
        userIds: wanted.flatMap((handle) => personOf.get(handle) ?? []),
    };
}
