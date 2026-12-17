import { afterAll, beforeAll, expect, test } from 'bun:test';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { authorizeToolConnection, readGrantedConnections } from '../src/server-mcp/agent-access.ts';
import { agentHasConnection } from '../src/server-mcp/project-grants.ts';
import { modelToolName } from '../src/server-mcp/tool-catalog.ts';
import { agentCreationFixture } from './agent-creation.fixture.ts';
import { ensureCaptainsProject } from './agent-home.fixture.ts';

const fixture = agentCreationFixture();
const linearId = `mcp_${'p'.repeat(16)}`;
const jiraId = `mcp_${'j'.repeat(16)}`;

let connection: HausConnection;
let crewAgentId: string;
let personTaskAgentId: string;

beforeAll(async () => {
    connection = await connectHausDatabase(fixture.harness.databaseUrl);
    for (const [id, name] of [
        [linearId, 'Linear'],
        [jiraId, 'Jira'],
    ] as const) {
        await fixture.harness.sql`
            insert into mcp_connections (id, server_id, name, url, auth, connected, header_names, tools)
            values (${id}, ${fixture.serverId}, ${name}, 'https://mcp.example.test/mcp', 'none',
                    true, '{}', ARRAY['search'])
        `;
    }
    await setConnection(fixture.channelId, linearId, true);
    await setConnection(await ensureCaptainsProject(fixture.owner, fixture.serverId), jiraId, true);

    const captain = await fixture.mintRunner('run_project_connection_captain');
    const started = await fixture.post('/api/agent/tasks/start', captain, {
        brief: 'Sweep the stale Linear issues.',
        machine: fixture.computerId,
    });
    const { shortId } = (started.body as { task: { shortId: string } }).task;
    const crew = await fixture.owner.trpc.task.get.query({ serverId: fixture.serverId, shortId });
    crewAgentId = crew.agentId ?? '';

    const { task } = await fixture.owner.trpc.task.start.mutate({
        computerId: fixture.computerId,
        model: 'gpt-5.6-sol',
        projectId: fixture.channelId,
        prompt: 'Triage the new Linear issues',
        requestId: 'req-project-connection-person',
        serverId: fixture.serverId,
    });
    personTaskAgentId = task.agentId ?? '';
});

afterAll(async () => {
    await connection?.close();
});

test('a Captain and every Task in its Project use the Project’s connections, and no other', async () => {
    const agents = [fixture.orbitAgentId, crewAgentId, personTaskAgentId];
    expect(new Set(agents).size).toBe(3);
    for (const agentId of agents) {
        expect(await granted(agentId)).toEqual(['Linear']);
        await expect(authorize(agentId, linearId)).resolves.toEqual({
            id: linearId,
            name: 'Linear',
            preset: null,
        });
        await expect(authorize(agentId, jiraId)).rejects.toMatchObject({
            code: 'MCP_DENIED',
            message:
                "This Project has no access to the Jira connection. Ask a Server Owner or Admin to add Jira to this Project's connections.",
        });
    }
    expect(await granted(fixture.peerAgentId)).toEqual(['Jira']);
});

test('removing a connection from a Project cuts off its Captain and Tasks at the next call', async () => {
    await setConnection(fixture.channelId, linearId, false);
    for (const agentId of [fixture.orbitAgentId, crewAgentId, personTaskAgentId]) {
        expect(await granted(agentId)).toEqual([]);
        expect(await agentHasConnection(connection.db, scope(agentId), linearId)).toBe(false);
        await expect(authorize(agentId, linearId)).rejects.toMatchObject({ code: 'MCP_DENIED' });
    }
    await setConnection(fixture.channelId, linearId, true);
    expect(await agentHasConnection(connection.db, scope(crewAgentId), linearId)).toBe(true);
});

function scope(agentId: string) {
    return { agentId, serverId: fixture.serverId };
}

async function granted(agentId: string) {
    const connections = await readGrantedConnections(connection.db, scope(agentId));
    return connections.map((entry) => entry.name).toSorted();
}

function authorize(agentId: string, connectionId: string) {
    return authorizeToolConnection(
        connection.db,
        scope(agentId),
        modelToolName(connectionId, 'search')
    );
}

async function setConnection(projectId: string, connectionId: string, enabled: boolean) {
    await fixture.owner.trpc.project.setConnection.mutate({
        connectionId,
        enabled,
        projectId,
        serverId: fixture.serverId,
    });
}
