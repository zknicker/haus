import { and, eq } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { mcpConnectionsTable, projectMcpConnectionGrantsTable } from '../postgres/schema.ts';
import { McpDeniedError } from './errors.ts';
import { type AgentScope, agentProjectId } from './project-grants.ts';
import { isModelToolNameOf } from './tool-catalog.ts';

export interface ConnectionRef {
    readonly id: string;
    readonly name: string;
}

export interface GrantedConnection extends ConnectionRef {
    readonly preset: string | null;
    readonly url: string;
}

export type ToolAccess =
    | { readonly kind: 'granted'; readonly connection: ConnectionRef }
    | { readonly kind: 'ungranted'; readonly connection: ConnectionRef }
    | { readonly kind: 'disconnected'; readonly connection: ConnectionRef }
    | { readonly kind: 'unknown' };

export interface ConnectionAccessRow {
    readonly connected: boolean;
    readonly granted: boolean;
    readonly id: string;
    readonly name: string;
}

export async function readGrantedConnections(db: HausDatabase, scope: AgentScope) {
    return await db
        .select({
            id: mcpConnectionsTable.id,
            name: mcpConnectionsTable.name,
            preset: mcpConnectionsTable.preset,
            url: mcpConnectionsTable.url,
        })
        .from(projectMcpConnectionGrantsTable)
        .innerJoin(
            mcpConnectionsTable,
            and(
                eq(mcpConnectionsTable.serverId, projectMcpConnectionGrantsTable.serverId),
                eq(mcpConnectionsTable.id, projectMcpConnectionGrantsTable.connectionId)
            )
        )
        .where(
            and(
                eq(projectMcpConnectionGrantsTable.serverId, scope.serverId),
                eq(projectMcpConnectionGrantsTable.projectId, agentProjectId(scope)),
                eq(mcpConnectionsTable.connected, true)
            )
        );
}

export async function authorizeToolConnection(
    db: HausDatabase,
    scope: AgentScope,
    visibleName: string
) {
    const rows = await db
        .select({
            connected: mcpConnectionsTable.connected,
            grantedProjectId: projectMcpConnectionGrantsTable.projectId,
            preset: mcpConnectionsTable.preset,
            id: mcpConnectionsTable.id,
            name: mcpConnectionsTable.name,
        })
        .from(mcpConnectionsTable)
        .leftJoin(
            projectMcpConnectionGrantsTable,
            and(
                eq(projectMcpConnectionGrantsTable.serverId, mcpConnectionsTable.serverId),
                eq(projectMcpConnectionGrantsTable.connectionId, mcpConnectionsTable.id),
                eq(projectMcpConnectionGrantsTable.projectId, agentProjectId(scope))
            )
        )
        .where(eq(mcpConnectionsTable.serverId, scope.serverId));
    const access = decideToolAccess(
        rows.map((row) => ({
            connected: row.connected,
            granted: row.grantedProjectId !== null,
            id: row.id,
            name: row.name,
        })),
        visibleName
    );
    if (access.kind === 'granted') {
        const granted = rows.find((row) => row.id === access.connection.id);
        return { ...access.connection, preset: granted?.preset ?? null };
    }
    throw new McpDeniedError(deniedAccessMessage(access, visibleName));
}

export function decideToolAccess(rows: readonly ConnectionAccessRow[], visibleName: string) {
    const matches = rows.filter((row) => isModelToolNameOf(visibleName, row.id));
    const row = matches.find((match) => match.granted && match.connected) ?? matches[0];
    if (!row) {
        return { kind: 'unknown' } satisfies ToolAccess;
    }
    const connection = { id: row.id, name: row.name };
    if (!row.connected) {
        return { connection, kind: 'disconnected' } satisfies ToolAccess;
    }
    if (!row.granted) {
        return { connection, kind: 'ungranted' } satisfies ToolAccess;
    }
    return { connection, kind: 'granted' } satisfies ToolAccess;
}

export function missingGrantMessage(connectionName: string) {
    return `This Project has no access to the ${connectionName} connection. Ask a Server Owner or Admin to add ${connectionName} to this Project's connections.`;
}

export function toolNotOffered(connection: ConnectionRef, visibleName: string) {
    return new McpDeniedError(
        `The ${connection.name} connection does not offer ${visibleName}. Run tools.search to find its current tools.`
    );
}

function deniedAccessMessage(
    access: Exclude<ToolAccess, { kind: 'granted' }>,
    visibleName: string
) {
    switch (access.kind) {
        case 'ungranted':
            return missingGrantMessage(access.connection.name);
        case 'disconnected':
            return `The ${access.connection.name} connection is disconnected. Ask a Server Owner or Admin to reconnect ${access.connection.name}.`;
        case 'unknown':
            return `No connection on this Haus Server offers ${visibleName}. Run tools.search to find the tools this Agent can use.`;
        default: {
            const unreachable: never = access;
            return unreachable;
        }
    }
}
