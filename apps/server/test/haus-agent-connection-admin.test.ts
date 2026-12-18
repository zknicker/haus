import { beforeAll, expect, test } from 'bun:test';
import { agentCreationFixture } from './agent-creation.fixture.ts';
import { createHausClient, type HausClient } from './haus-client.ts';

const fixture = agentCreationFixture();
const linearId = `mcp_${'l'.repeat(16)}`;
const offlineId = `mcp_${'o'.repeat(16)}`;
const offsiteId = `mcp_${'x'.repeat(16)}`;

let member: HausClient;
let captains: { id: string; key: string; name: string };
let product: { id: string; key: string; name: string };

beforeAll(async () => {
    member = await fixture.signIn('user_connection_admin_member', ['erin@haus.test']);
    const { token } = await fixture.owner.trpc.invitation.create.mutate({
        email: 'erin@haus.test',
        serverId: fixture.serverId,
    });
    await member.trpc.invitation.accept.mutate({ token });
    await seedConnection(linearId, fixture.serverId, 'Linear', true);
    await seedConnection(offlineId, fixture.serverId, 'Notion', false);
    await seedConnection(offsiteId, fixture.otherServerId, 'Offsite Linear', true);
    const projects = await fixture.owner.trpc.project.list.query({ serverId: fixture.serverId });
    const pick = (name: string) => {
        const project = projects.find((candidate) => candidate.name === name);
        if (!project) {
            throw new Error(`missing Project ${name}`);
        }
        return { id: project.chatId, key: project.key, name: project.name };
    };
    captains = pick('captains');
    product = pick('product');
});

async function seedConnection(id: string, serverId: string, name: string, connected: boolean) {
    await fixture.harness.sql`
        insert into mcp_connections (id, server_id, name, url, auth, connected, header_names, tools)
        values (${id}, ${serverId}, ${name}, 'https://mcp.example.test/mcp', 'oauth', ${connected},
                '{}', ARRAY['search'])
    `;
}

async function readGrants(projectId: string) {
    const rows = (await fixture.harness.sql`
        select connection_id from project_mcp_connection_grants
        where server_id = ${fixture.serverId} and project_id = ${projectId}
        order by connection_id
    `) as { connection_id: string }[];
    return rows.map((row) => row.connection_id);
}

async function list(runner: { token: string }) {
    const response = await fetch(new URL('/api/agent/connections', fixture.harness.url), {
        headers: { authorization: `Bearer ${runner.token}` },
    });
    return { body: (await response.json()) as Record<string, unknown>, status: response.status };
}

function setAdmin(agentId: string, connectionAdmin: boolean, client = fixture.owner) {
    return client.trpc.agent.setConnectionAdmin.mutate({
        agentId,
        connectionAdmin,
        serverId: fixture.serverId,
    });
}

test('an Agent that is not a connection admin is refused on list, grant, and revoke', async () => {
    const runner = await fixture.mintRunner('run_connection_unflagged', fixture.peerAgentId);
    const body = { connection: 'Linear', project: captains.key };

    for (const response of [
        await list(runner),
        await fixture.post('/api/agent/connections/grant', runner, body),
        await fixture.post('/api/agent/connections/revoke', runner, body),
    ]) {
        expect(response.status).toBe(403);
        expect(response.body.code).toBe('CONNECTION_ADMIN_REQUIRED');
        expect(String(response.body.message)).toContain('Server Owner or Admin');
    }
    expect(await readGrants(captains.id)).toEqual([]);
});

test('a connection admin lists, grants, and revokes for another Project and its own', async () => {
    expect(await setAdmin(fixture.orbitAgentId, true)).toEqual({
        agentId: fixture.orbitAgentId,
        connectionAdmin: true,
    });
    const agents = await fixture.owner.trpc.agent.list.query({ serverId: fixture.serverId });
    expect(agents.find((agent) => agent.id === fixture.orbitAgentId)?.connectionAdmin).toBe(true);
    expect(agents.find((agent) => agent.id === fixture.peerAgentId)?.connectionAdmin).toBe(false);
    const runner = await fixture.mintRunner('run_connection_admin');

    const granted = await fixture.post('/api/agent/connections/grant', runner, {
        connection: 'linear',
        project: `#${captains.name}`,
    });
    expect(granted.status).toBe(200);
    expect(granted.body).toEqual({
        changed: true,
        connection: { id: linearId, name: 'Linear' },
        enabled: true,
        project: captains,
    });
    expect(await readGrants(captains.id)).toEqual([linearId]);

    const again = await fixture.post('/api/agent/connections/grant', runner, {
        connection: linearId,
        project: captains.id,
    });
    expect(again.body).toMatchObject({ changed: false, enabled: true });

    const own = await fixture.post('/api/agent/connections/grant', runner, {
        connection: 'Linear',
        project: product.key.toLowerCase(),
    });
    expect(own.body).toMatchObject({ changed: true, enabled: true });

    const listed = await list(runner);
    expect(listed.status).toBe(200);
    expect(listed.body).toEqual({
        connections: [
            { connected: true, id: linearId, name: 'Linear', projects: [captains, product] },
            { connected: false, id: offlineId, name: 'Notion', projects: [] },
        ],
    });
    expect(JSON.stringify(listed.body)).not.toContain('mcp.example.test');

    for (const project of [captains.key, product.key]) {
        const revoked = await fixture.post('/api/agent/connections/revoke', runner, {
            connection: 'Linear',
            project,
        });
        expect(revoked.body).toMatchObject({ changed: true, enabled: false });
    }
    expect(await readGrants(captains.id)).toEqual([]);
    expect(await readGrants(product.id)).toEqual([]);
});

test('a connection admin cannot enable a disconnected or offsite connection or name an unknown Project', async () => {
    await setAdmin(fixture.orbitAgentId, true);
    const runner = await fixture.mintRunner('run_connection_admin_refusals');

    const disconnected = await fixture.post('/api/agent/connections/grant', runner, {
        connection: 'Notion',
        project: captains.key,
    });
    expect(disconnected.status).toBe(409);
    expect(disconnected.body.code).toBe('CONNECTION_NOT_CONNECTED');

    const offsiteConnection = await fixture.post('/api/agent/connections/grant', runner, {
        connection: offsiteId,
        project: captains.key,
    });
    expect(offsiteConnection.status).toBe(404);
    expect(offsiteConnection.body.code).toBe('CONNECTION_NOT_FOUND');

    const unknownProject = await fixture.post('/api/agent/connections/grant', runner, {
        connection: 'Linear',
        project: '#nowhere',
    });
    expect(unknownProject.status).toBe(404);
    expect(unknownProject.body.code).toBe('PROJECT_NOT_FOUND');
    expect(await readGrants(captains.id)).toEqual([]);
});

test('a duplicate connection name is ambiguous and names nothing', async () => {
    await setAdmin(fixture.orbitAgentId, true);
    const duplicateId = `mcp_${'d'.repeat(16)}`;
    await seedConnection(duplicateId, fixture.serverId, 'Twin', true);
    await seedConnection(`mcp_${'e'.repeat(16)}`, fixture.serverId, 'twin', true);
    const runner = await fixture.mintRunner('run_connection_admin_ambiguous');

    const ambiguous = await fixture.post('/api/agent/connections/grant', runner, {
        connection: 'Twin',
        project: captains.key,
    });
    expect(ambiguous.status).toBe(409);
    expect(ambiguous.body.code).toBe('AMBIGUOUS_TARGET');

    const byId = await fixture.post('/api/agent/connections/grant', runner, {
        connection: duplicateId,
        project: captains.key,
    });
    expect(byId.body).toMatchObject({ changed: true });
    await fixture.post('/api/agent/connections/revoke', runner, {
        connection: duplicateId,
        project: captains.key,
    });
});

test('turning the flag off revokes the Agent route at once', async () => {
    await setAdmin(fixture.orbitAgentId, true);
    const runner = await fixture.mintRunner('run_connection_admin_revoked');
    await setAdmin(fixture.orbitAgentId, false);

    const refused = await fixture.post('/api/agent/connections/grant', runner, {
        connection: 'Linear',
        project: captains.key,
    });
    expect(refused.status).toBe(403);
    expect(refused.body.code).toBe('CONNECTION_ADMIN_REQUIRED');
});

test('only a human Owner or Admin sets the flag; a Member and an Agent credential cannot', async () => {
    await expect(setAdmin(fixture.peerAgentId, true, member)).rejects.toThrow(/Owner or Admin/u);

    const runner = await fixture.mintRunner(
        'run_connection_admin_self_promote',
        fixture.peerAgentId
    );
    const asAgent = createHausClient(fixture.harness, runner.token);
    await expect(setAdmin(fixture.peerAgentId, true, asAgent)).rejects.toThrow();
    asAgent.close();

    const selfProfile = await fixture.post('/api/agent/profile/update', runner, {
        connectionAdmin: true,
    });
    expect(selfProfile.status).toBe(400);

    const agents = await fixture.owner.trpc.agent.list.query({ serverId: fixture.serverId });
    expect(agents.find((agent) => agent.id === fixture.peerAgentId)?.connectionAdmin).toBe(false);
});

test('only a human Owner or Admin adds a connection to a Project in the App', async () => {
    const { owner, serverId } = fixture;
    const projectId = captains.id;
    expect(
        await owner.trpc.project.setConnection.mutate({
            connectionId: linearId,
            enabled: true,
            projectId,
            serverId,
        })
    ).toEqual({ connectionId: linearId, projectId });
    expect(await readGrants(projectId)).toEqual([linearId]);

    await expect(
        member.trpc.project.setConnection.mutate({
            connectionId: linearId,
            enabled: false,
            projectId,
            serverId,
        })
    ).rejects.toThrow(/Only a Server Owner or Admin can change a Project’s connections/u);
    await expect(
        owner.trpc.project.setConnection.mutate({
            connectionId: offlineId,
            enabled: true,
            projectId,
            serverId,
        })
    ).rejects.toThrow(/Connect this MCP server before adding it to a Project/u);

    await owner.trpc.project.setConnection.mutate({
        connectionId: linearId,
        enabled: false,
        projectId,
        serverId,
    });
    expect(await readGrants(projectId)).toEqual([]);
});

test('proactive work defaults on and only managers can pause it', async () => {
    const { serverId, orbitAgentId: agentId } = fixture;
    const read = async () =>
        (await fixture.owner.trpc.agent.list.query({ serverId })).find(
            (agent) => agent.id === agentId
        )?.proactiveWork;
    const pause = { serverId, agentId, proactiveWork: false };
    expect(await read()).toBe(true);
    await expect(member.trpc.agent.setProactiveWork.mutate(pause)).rejects.toThrow(
        /Owner or Admin/u
    );
    await fixture.owner.trpc.agent.setProactiveWork.mutate(pause);
    expect(await read()).toBe(false);
    await fixture.owner.trpc.agent.setProactiveWork.mutate({ ...pause, proactiveWork: true });
    expect(await read()).toBe(true);
});
