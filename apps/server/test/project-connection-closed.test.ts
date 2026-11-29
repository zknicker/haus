import { beforeAll, expect, test } from 'bun:test';
import { agentCreationFixture } from './agent-creation-fixture.ts';
import { createTestProject } from './project.fixture.ts';

const fixture = agentCreationFixture();
const linearId = `mcp_${'c'.repeat(16)}`;

let archivedId: string;
let deletedId: string;

beforeAll(async () => {
    await fixture.harness.sql`
        insert into mcp_connections (id, server_id, name, url, auth, connected, header_names, tools)
        values (${linearId}, ${fixture.serverId}, 'Linear', 'https://mcp.example.test/mcp', 'none',
                true, '{}', ARRAY['search'])
    `;
    const serverId = fixture.serverId;
    archivedId = (await createTestProject(fixture.owner, { name: 'shelved', serverId })).id;
    deletedId = (await createTestProject(fixture.owner, { name: 'gone', serverId })).id;
    for (const projectId of [archivedId, deletedId]) {
        await setConnection(projectId, true);
    }
    await fixture.owner.trpc.chat.archiveChannel.mutate({ chatId: archivedId, serverId });
    await fixture.owner.trpc.chat.deleteChannel.mutate({
        chatId: deletedId,
        confirmation: 'gone',
        serverId,
    });
    await fixture.owner.trpc.agent.setConnectionAdmin.mutate({
        agentId: fixture.orbitAgentId,
        connectionAdmin: true,
        serverId,
    });
});

test('an archived Project refuses connection changes from a person', async () => {
    for (const enabled of [true, false]) {
        await expect(setConnection(archivedId, enabled)).rejects.toMatchObject({
            data: { code: 'CONFLICT' },
            message: 'This Project is archived. Restore it before changing its connections.',
        });
    }
    await expect(setConnection(deletedId, true)).rejects.toMatchObject({
        data: { code: 'NOT_FOUND' },
    });
});

test('a connection admin neither sees nor names an archived or deleted Project', async () => {
    const runner = await fixture.mintRunner('run_project_connection_closed');
    const listed = await fetch(new URL('/api/agent/connections', fixture.harness.url), {
        headers: { authorization: `Bearer ${runner.token}` },
    });
    expect(await listed.json()).toEqual({
        connections: [{ connected: true, id: linearId, name: 'Linear', projects: [] }],
    });
    for (const project of ['#shelved', archivedId, '#gone', deletedId]) {
        const granted = await fixture.post('/api/agent/connections/grant', runner, {
            connection: 'Linear',
            project,
        });
        expect(granted).toMatchObject({ body: { code: 'PROJECT_NOT_FOUND' }, status: 404 });
    }
});

function setConnection(projectId: string, enabled: boolean) {
    return fixture.owner.trpc.project.setConnection.mutate({
        connectionId: linearId,
        enabled,
        projectId,
        serverId: fixture.serverId,
    });
}
