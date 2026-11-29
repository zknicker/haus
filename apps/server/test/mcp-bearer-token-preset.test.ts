import { afterAll, beforeAll, expect, test } from 'bun:test';
import { skoolHostedUrl } from '../src/hosted-mcp/catalog.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { createMcpPresetAccount, replaceMcpPresetToken } from '../src/server-mcp/presets.ts';
import { makeClient } from '../src/server-mcp/runtime-test-fixtures.ts';
import { McpRuntime } from '../src/server-mcp/runtime.ts';
import {
    createMcpConnection,
    disconnectMcpConnection,
    replaceMcpHeaders,
} from '../src/server-mcp/service.ts';
import { connectSkool } from '../src/server-mcp/skool.ts';
import { listMcpConnections } from '../src/server-mcp/state.ts';
import { makeServerRuntime } from '../src/server-runtime.ts';
import { testSqlAgentHome } from './agent-home.ts';
import { createHausClient, type HausClient } from './haus-client.ts';
import { type HausServerHarness, startHausServerHarness } from './haus-server-harness.ts';

const serverEffectRuntime = makeServerRuntime();
const token = 'AAAAAAAAAAAAAAAAAAAAAFixture%2BToken';
const noIcon = () => Promise.resolve(null);
const agentId = 'agt_bearer_grant';

let harness: HausServerHarness;
let connection: HausConnection;
let owner: HausClient;
let runtime: McpRuntime;
let member: { subject: string; id: string };
let serverId: string;
let skoolRequest: typeof fetch;

beforeAll(async () => {
    harness = await startHausServerHarness();
    connection = await connectHausDatabase(harness.databaseUrl);
    owner = createHausClient(harness, await harness.humans.mintSessionToken('x-owner'));
    serverId = (await owner.trpc.server.create.mutate({ displayName: 'X', slug: 'x-preset' })).id;
    const [user] = (await harness.sql`
        select id from users where auth_subject = 'x-owner'
    `) as { id: string }[];
    member = { subject: 'x-owner', id: user?.id ?? '' };
    await harness.sql`
        insert into agents (id, server_id, handle, display_name, home_timezone, home_project_id)
        values (${agentId}, ${serverId}, 'granted', 'Granted', 'America/New_York', ${await testSqlAgentHome(harness.sql, serverId)})
    `;
    // Discovery never leaves the process: the fixture client stands in for api.x.com.
    runtime = new McpRuntime(connection.db, serverEffectRuntime, {
        clientFactory: () => Promise.resolve(makeClient('xmcp').client),
        hostedMcps: {
            health: () => [{ id: 'skool', status: 'ready', restarts: 0 }],
            request: (_id, path, init) => skoolRequest(new URL(path, 'https://skool.test'), init),
        },
    });
});

afterAll(async () => {
    await runtime?.close();
    await serverEffectRuntime.dispose();
    owner?.close();
    await connection?.close();
    await harness?.close();
});

test.each([
    ['x', 'X', 'https://api.x.com/mcp'],
    ['factory', 'Factory', 'https://factory-agent.merchbase.co/mcp'],
] as const)(
    '%s stores its token as a Server-only Authorization header',
    async (preset, name, url) => {
        const created = await createMcpPresetAccount(connection.db, runtime, noIcon, member, {
            bearerToken: token,
            name,
            preset,
            serverId,
        });

        expect(created).toMatchObject({
            auth: 'headers',
            connected: true,
            headerNames: ['Authorization'],
            preset,
            tools: ['echo'],
            url,
        });
        const [secret] = (await harness.sql`
        select secret from mcp_secrets where connection_id = ${created.id}
    `) as { secret: { headers: Record<string, string> } }[];
        expect(secret?.secret.headers).toEqual({ Authorization: `Bearer ${token}` });
        const listed = await owner.trpc.mcp.list.query({ serverId });
        expect(JSON.stringify(listed)).not.toContain(token);
        expect(
            JSON.stringify(await listMcpConnections(connection.db, member, serverId))
        ).not.toContain(token);

        await grant(created.id);
        const replacedConnection = await replaceMcpPresetToken(
            connection.db,
            runtime,
            noIcon,
            member,
            {
                bearerToken: 'replacement-token',
                connectionId: created.id,
                serverId,
            }
        );
        const [replaced] = (await harness.sql`
        select secret from mcp_secrets where connection_id = ${created.id}
    `) as { secret: { headers: Record<string, string> } }[];
        expect(replaced?.secret.headers).toEqual({ Authorization: 'Bearer replacement-token' });
        expect(replacedConnection.connected).toBe(true);
        expect(await grantedAgents(created.id)).toEqual([agentId]);

        await disconnectMcpConnection(connection.db, runtime, member, {
            connectionId: created.id,
            serverId,
        });
        const [cleared] = (await harness.sql`
        select secret from mcp_secrets where connection_id = ${created.id}
    `) as { secret: { headers: Record<string, string> } }[];
        expect(cleared?.secret.headers).toEqual({});
        expect(await grantedAgents(created.id)).toEqual([]);
    }
);

test('replacing custom header credentials keeps Agent grants', async () => {
    const created = await createMcpConnection(connection.db, runtime, noIcon, member, {
        auth: 'headers',
        headers: { 'X-Api-Key': 'first-key' },
        name: 'Custom headers',
        oauthScopes: [],
        serverId,
        url: 'https://custom-headers.example.test/mcp',
    });
    await grant(created.id);

    const replaced = await replaceMcpHeaders(connection.db, runtime, noIcon, member, {
        connectionId: created.id,
        headers: { 'X-Api-Key': 'second-key' },
        serverId,
    });

    expect(replaced).toMatchObject({ connected: true, headerNames: ['X-Api-Key'] });
    expect(await grantedAgents(created.id)).toEqual([agentId]);
});

test('the X preset rejects a missing token and arbitrary header edits', async () => {
    await expect(
        owner.trpc.mcp.addPresetAccount.mutate({
            name: 'X',
            preset: 'x',
            serverId,
        } as never)
    ).rejects.toThrow();
    await expect(
        owner.trpc.mcp.addPresetAccount.mutate({
            bearerToken: token,
            name: 'MerchBase',
            preset: 'merchbase',
            serverId,
        } as never)
    ).rejects.toThrow();

    const created = await createMcpPresetAccount(connection.db, runtime, noIcon, member, {
        bearerToken: token,
        name: 'X',
        preset: 'x',
        serverId,
    });
    await expect(
        owner.trpc.mcp.replaceHeaders.mutate({
            connectionId: created.id,
            headers: { Authorization: 'Bearer other' },
            serverId,
        })
    ).rejects.toThrow('token');

    const oauth = await owner.trpc.mcp.addPresetAccount.mutate({
        name: 'MerchBase',
        preset: 'merchbase',
        serverId,
    });
    await expect(
        owner.trpc.mcp.replacePresetToken.mutate({
            bearerToken: token,
            connectionId: oauth.id,
            serverId,
        })
    ).rejects.toThrow('bearer token');
});

test('Skool uses the configured service endpoint and keeps account tokens Server-only', async () => {
    const session = {
        auth_token: 'native-auth',
        cookie_header: 'auth_token=native-auth; aws-waf-token=native-waf',
        waf_token: 'native-waf',
    };
    let provisioned = false;
    const request: typeof fetch = Object.assign(
        async (url: string | URL | Request, init?: RequestInit) => {
            expect(String(url)).toBe('https://skool.test/accounts');
            expect(init?.headers).not.toHaveProperty('Authorization');
            expect(JSON.parse(String(init?.body)).session).toEqual(session);
            provisioned = true;
            return Response.json({ bearerToken: 'skool-fixture-token' });
        },
        { preconnect: fetch.preconnect }
    );
    skoolRequest = request;
    await expect(
        connectSkool(connection.db, runtime, noIcon, null, { serverId, session })
    ).rejects.toThrow();
    expect(provisioned).toBe(false);
    const created = await connectSkool(connection.db, runtime, noIcon, member, {
        serverId,
        session,
    });
    expect(created).toMatchObject({
        auth: 'headers',
        connected: true,
        preset: 'skool',
        url: skoolHostedUrl,
    });
    expect(JSON.stringify(await listMcpConnections(connection.db, member, serverId))).not.toContain(
        'skool-fixture-token'
    );
    expect(JSON.stringify(created)).not.toContain('native-auth');
    await grant(created.id);
    await connectSkool(connection.db, runtime, noIcon, member, {
        connectionId: created.id,
        serverId,
        session,
    });
    expect(await grantedAgents(created.id)).toEqual([agentId]);
    await disconnectMcpConnection(connection.db, runtime, member, {
        connectionId: created.id,
        serverId,
    });
    const [cleared] = (await harness.sql`
        select secret from mcp_secrets where connection_id = ${created.id}
    `) as { secret: { headers: Record<string, string> } }[];
    expect(cleared?.secret.headers).toEqual({});
});

test('failed Skool provisioning revokes the temporary account and hides response details', async () => {
    let provisionedKey: string | undefined;
    let revoked = false;
    const request: typeof fetch = Object.assign(
        async (url: string | URL | Request, init?: RequestInit) => {
            if (init?.method === 'POST') {
                provisionedKey = JSON.parse(String(init.body)).key;
                return Response.json({ unexpected: 'private-session-detail' });
            }
            expect(String(url)).toBe(`https://skool.test/accounts/${provisionedKey}`);
            expect(init?.method).toBe('DELETE');
            revoked = true;
            return Response.json({ revoked: true });
        },
        { preconnect: fetch.preconnect }
    );
    skoolRequest = request;
    await expect(
        connectSkool(connection.db, runtime, noIcon, member, {
            serverId,
            session: {
                auth_token: 'native-auth',
                cookie_header: 'auth_token=native-auth',
                waf_token: 'native-waf',
            },
        })
    ).rejects.toThrow('Could not finish connecting Skool. Try again.');
    expect(revoked).toBe(true);
});

async function grant(connectionId: string) {
    await harness.sql`
        insert into project_mcp_connection_grants (server_id, project_id, connection_id)
        select server_id, home_project_id, ${connectionId} from agents
        where server_id = ${serverId} and id = ${agentId}
    `;
}

async function grantedAgents(connectionId: string): Promise<string[]> {
    const rows = (await harness.sql`
        select a.id as agent_id from project_mcp_connection_grants g
        join agents a on a.server_id = g.server_id and a.home_project_id = g.project_id
        where g.connection_id = ${connectionId}
    `) as { agent_id: string }[];
    return rows.map((row) => row.agent_id);
}
