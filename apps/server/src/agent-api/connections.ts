import type {
    AgentConnectionGrantInput,
    AgentConnectionGrantReceipt,
    AgentConnectionList,
    AgentConnectionProject,
} from '@haus/api';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import type { ResolvedRunner } from '../computers/runner-credentials.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    chatsTable,
    mcpConnectionsTable,
    projectMcpConnectionGrantsTable,
    projectsTable,
    taskKeysTable,
} from '../postgres/schema.ts';
import { ConnectionAdminRequiredError } from '../server-mcp/grant-errors.ts';
import { isConnectionAdmin, writeProjectConnection } from '../server-mcp/state.ts';

/** A name matched nothing, or more than one record, on the runner's Server. */
export class ConnectionTargetError extends Error {
    constructor(
        readonly code: 'AMBIGUOUS_TARGET' | 'CONNECTION_NOT_FOUND' | 'PROJECT_NOT_FOUND',
        message: string
    ) {
        super(message);
        this.name = 'ConnectionTargetError';
    }
}

/**
 * `haus connection list`: every connection on the runner's Server with the Projects that have
 * it. Only a connection admin may read it; it carries no URL, header names, or secrets.
 */
export async function listAgentConnections(
    db: HausDatabase,
    runner: ResolvedRunner
): Promise<AgentConnectionList> {
    if (!(await isConnectionAdmin(db, runner.serverId, runner.agentId))) {
        throw new ConnectionAdminRequiredError();
    }
    const connections = await db
        .select({
            connected: mcpConnectionsTable.connected,
            id: mcpConnectionsTable.id,
            name: mcpConnectionsTable.name,
        })
        .from(mcpConnectionsTable)
        .where(eq(mcpConnectionsTable.serverId, runner.serverId))
        .orderBy(asc(mcpConnectionsTable.name), asc(mcpConnectionsTable.id));
    const grants = await db
        .select({ ...projectColumns, connectionId: projectMcpConnectionGrantsTable.connectionId })
        .from(projectMcpConnectionGrantsTable)
        .innerJoin(
            projectsTable,
            and(
                eq(projectsTable.serverId, projectMcpConnectionGrantsTable.serverId),
                eq(projectsTable.chatId, projectMcpConnectionGrantsTable.projectId)
            )
        )
        .innerJoin(chatsTable, projectChatJoin)
        .innerJoin(taskKeysTable, projectKeyJoin)
        .where(and(eq(projectMcpConnectionGrantsTable.serverId, runner.serverId), liveProject))
        .orderBy(asc(chatsTable.name));
    return {
        connections: connections.map((connection) => ({
            ...connection,
            projects: grants
                .filter((grant) => grant.connectionId === connection.id)
                .map(({ id, key, name }) => ({ id, key, name })),
        })),
    };
}

/**
 * `haus connection grant` / `revoke`: one Project, one connection, through the same grant write
 * the human path uses. The authorization step (connection admin) runs inside that write.
 */
export async function changeAgentConnectionGrant(
    db: HausDatabase,
    runner: ResolvedRunner,
    input: AgentConnectionGrantInput & { enabled: boolean }
): Promise<AgentConnectionGrantReceipt> {
    // Refuse a non-admin before resolving names, so the refusal never reveals what exists.
    if (!(await isConnectionAdmin(db, runner.serverId, runner.agentId))) {
        throw new ConnectionAdminRequiredError();
    }
    const project = await resolveProject(db, runner.serverId, input.project);
    const connection = await resolveConnection(db, runner.serverId, input.connection);
    const { changed } = await writeProjectConnection(
        db,
        { agentId: runner.agentId, kind: 'agent' },
        {
            connectionId: connection.id,
            enabled: input.enabled,
            projectId: project.id,
            serverId: runner.serverId,
        }
    );
    return { changed, connection, enabled: input.enabled, project };
}

const projectColumns = {
    id: projectsTable.chatId,
    key: taskKeysTable.key,
    name: sql<string>`coalesce(${chatsTable.name}, '')`,
};
const projectChatJoin = and(
    eq(chatsTable.serverId, projectsTable.serverId),
    eq(chatsTable.id, projectsTable.chatId)
);
const liveProject = and(isNull(chatsTable.archivedAt), isNull(chatsTable.deletedAt));
const projectKeyJoin = and(
    eq(taskKeysTable.serverId, projectsTable.serverId),
    eq(taskKeysTable.id, projectsTable.taskKeyId)
);

/** A Project of this Server by id, key, or exact name, with or without its leading `#`. */
async function resolveProject(
    db: HausDatabase,
    serverId: string,
    reference: string
): Promise<AgentConnectionProject> {
    const name = reference.startsWith('#') ? reference.slice(1) : reference;
    const matches = await db
        .select(projectColumns)
        .from(projectsTable)
        .innerJoin(chatsTable, projectChatJoin)
        .innerJoin(taskKeysTable, projectKeyJoin)
        .where(
            and(
                eq(projectsTable.serverId, serverId),
                liveProject,
                sql`(${projectsTable.chatId} = ${reference}
                    or lower(${taskKeysTable.key}) = lower(${reference})
                    or lower(${chatsTable.name}) = lower(${name}))`
            )
        )
        .limit(5);
    // An id or key is unique on the Server, so it wins over a name collision.
    const exact = matches.find(
        (project) =>
            project.id === reference || project.key.toLowerCase() === reference.toLowerCase()
    );
    return pickOne(exact ? [exact] : matches, reference, 'Project', 'PROJECT_NOT_FOUND');
}

/** A connection of this Server by id or exact (case-insensitive) name. */
async function resolveConnection(
    db: HausDatabase,
    serverId: string,
    reference: string
): Promise<{ id: string; name: string }> {
    const matches = await db
        .select({ id: mcpConnectionsTable.id, name: mcpConnectionsTable.name })
        .from(mcpConnectionsTable)
        .where(
            and(
                eq(mcpConnectionsTable.serverId, serverId),
                sql`(${mcpConnectionsTable.id} = ${reference}
                    or lower(${mcpConnectionsTable.name}) = lower(${reference}))`
            )
        )
        .limit(5);
    const exact = matches.find((connection) => connection.id === reference);
    return pickOne(exact ? [exact] : matches, reference, 'connection', 'CONNECTION_NOT_FOUND');
}

function pickOne<Match extends { id: string }>(
    matches: Match[],
    reference: string,
    noun: 'Project' | 'connection',
    notFound: 'CONNECTION_NOT_FOUND' | 'PROJECT_NOT_FOUND'
): Match {
    const [only, ...others] = matches;
    if (!only) {
        throw new ConnectionTargetError(
            notFound,
            `No ${noun} on this Server matches "${reference}".`
        );
    }
    if (others.length > 0) {
        throw new ConnectionTargetError(
            'AMBIGUOUS_TARGET',
            `More than one ${noun} on this Server matches "${reference}". Use its id from haus connection list.`
        );
    }
    return only;
}
