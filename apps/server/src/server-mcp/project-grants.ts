import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, projectMcpConnectionGrantsTable, tasksTable } from '../postgres/schema.ts';

type Reader = Pick<HausDatabase, 'select'>;

export interface AgentScope {
    readonly agentId: string;
    readonly serverId: string;
}

export function agentProjectId(scope: AgentScope) {
    return sql<string | null>`(
        select coalesce(${agentsTable.homeProjectId}, ${tasksTable.projectId})
        from ${agentsTable}
        left join ${tasksTable}
            on ${tasksTable.serverId} = ${agentsTable.serverId}
            and ${tasksTable.agentId} = ${agentsTable.id}
        where ${agentsTable.serverId} = ${scope.serverId}
            and ${agentsTable.id} = ${scope.agentId}
            and ${agentsTable.retiredAt} is null
    )`;
}

export async function agentHasConnection(db: Reader, scope: AgentScope, connectionId: string) {
    const [grant] = await db
        .select({ connectionId: projectMcpConnectionGrantsTable.connectionId })
        .from(projectMcpConnectionGrantsTable)
        .where(
            and(
                eq(projectMcpConnectionGrantsTable.serverId, scope.serverId),
                eq(projectMcpConnectionGrantsTable.connectionId, connectionId),
                eq(projectMcpConnectionGrantsTable.projectId, agentProjectId(scope))
            )
        )
        .limit(1);
    return grant !== undefined;
}

export async function readAgentsWithConnection(
    db: Reader,
    input: { agentIds?: readonly string[]; connectionId: string; serverId: string }
) {
    if (input.agentIds?.length === 0) {
        return new Set<string>();
    }
    const rows = await db
        .select({ agentId: agentsTable.id })
        .from(agentsTable)
        .leftJoin(
            tasksTable,
            and(
                eq(tasksTable.serverId, agentsTable.serverId),
                eq(tasksTable.agentId, agentsTable.id)
            )
        )
        .innerJoin(
            projectMcpConnectionGrantsTable,
            and(
                eq(projectMcpConnectionGrantsTable.serverId, agentsTable.serverId),
                eq(projectMcpConnectionGrantsTable.connectionId, input.connectionId),
                eq(
                    projectMcpConnectionGrantsTable.projectId,
                    sql`coalesce(${agentsTable.homeProjectId}, ${tasksTable.projectId})`
                )
            )
        )
        .where(
            and(
                eq(agentsTable.serverId, input.serverId),
                isNull(agentsTable.retiredAt),
                input.agentIds ? inArray(agentsTable.id, [...input.agentIds]) : undefined
            )
        );
    return new Set(rows.map((row) => row.agentId));
}
