import { and, asc, eq, ilike, isNull } from 'drizzle-orm';
import type { ResolvedRunner } from '../computers/runner-credentials.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, serverMembershipsTable, usersTable } from '../postgres/schema.ts';
import { listAgentChannels } from './channel-view.ts';
import { countDirectoryPeople } from './directory-counts.ts';
import { listDirectoryProjects } from './directory-projects.ts';

export interface AgentDirectoryQuery {
    agents: boolean;
    channels: boolean;
    humans: boolean;
    limit: number;
    offset: number;
    projects: boolean;
    query?: string;
}

export async function readAgentServerDirectory(
    db: HausDatabase,
    runner: ResolvedRunner,
    input: AgentDirectoryQuery
) {
    const all = !(input.agents || input.channels || input.humans || input.projects);
    const channels = (await listAgentChannels(db, runner)).filter(
        (channel) => !channel.archived && matches(input, [channel.name])
    );
    const projects = (await listDirectoryProjects(db, runner)).filter((project) =>
        matches(input, [project.name, project.key, project.description])
    );
    const shown = {
        agents: all || input.agents ? await listAgents(db, runner, input) : [],
        channels: all || input.channels ? page(channels, input) : [],
        humans: all || input.humans ? await listHumans(db, runner, input) : [],
        projects: all || input.projects ? page(projects, input) : [],
    };
    const total = {
        ...(await countDirectoryPeople(db, runner, input)),
        channels: channels.length,
        projects: projects.length,
    };
    return {
        ...shown,
        hasMore: {
            agents: input.offset + shown.agents.length < total.agents,
            channels: input.offset + shown.channels.length < total.channels,
            humans: input.offset + shown.humans.length < total.humans,
            projects: input.offset + shown.projects.length < total.projects,
        },
        limit: input.limit,
        offset: input.offset,
        total,
    };
}

function page<Row>(rows: readonly Row[], input: AgentDirectoryQuery) {
    return rows.slice(input.offset, input.offset + input.limit);
}

function matches(input: AgentDirectoryQuery, fields: ReadonlyArray<string | null>) {
    const query = input.query?.toLowerCase();
    return !query || fields.some((field) => field?.toLowerCase().includes(query));
}

async function listAgents(db: HausDatabase, runner: ResolvedRunner, input: AgentDirectoryQuery) {
    return await db
        .select({
            description: agentsTable.description,
            handle: agentsTable.handle,
            id: agentsTable.id,
        })
        .from(agentsTable)
        .where(
            and(
                eq(agentsTable.serverId, runner.serverId),
                isNull(agentsTable.retiredAt),
                eq(agentsTable.kind, 'captain'),
                input.query ? ilike(agentsTable.handle, `%${escapeLike(input.query)}%`) : undefined
            )
        )
        .orderBy(asc(agentsTable.handle))
        .offset(input.offset)
        .limit(input.limit)
        .then((rows) =>
            rows.map((row) => ({ description: row.description, handle: row.handle, id: row.id }))
        );
}

async function listHumans(db: HausDatabase, runner: ResolvedRunner, input: AgentDirectoryQuery) {
    return await db
        .select({
            description: usersTable.description,
            handle: serverMembershipsTable.handle,
            id: serverMembershipsTable.userId,
            timezone: usersTable.timezone,
        })
        .from(serverMembershipsTable)
        .innerJoin(usersTable, eq(usersTable.id, serverMembershipsTable.userId))
        .where(
            and(
                eq(serverMembershipsTable.serverId, runner.serverId),
                isNull(serverMembershipsTable.revokedAt),
                input.query
                    ? ilike(serverMembershipsTable.handle, `%${escapeLike(input.query)}%`)
                    : undefined
            )
        )
        .orderBy(asc(serverMembershipsTable.handle), asc(serverMembershipsTable.userId))
        .offset(input.offset)
        .limit(input.limit)
        .then((rows) =>
            rows.map((row) => ({
                description: row.description,
                handle: row.handle,
                id: row.id,
                timezone: row.timezone,
            }))
        );
}

function escapeLike(value: string) {
    return value.replaceAll(/[\\%_]/gu, '\\$&');
}
