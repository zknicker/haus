import { afterAll, beforeAll, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import {
    agentsTable,
    mcpConnectionsTable,
    projectMcpConnectionGrantsTable,
    serversTable,
} from '../src/postgres/schema.ts';
import { mcpUpdatedTopic } from '../src/realtime/topics.ts';
import { emptySecret } from '../src/server-mcp/connection-secret.ts';
import { McpRuntime } from '../src/server-mcp/runtime.ts';
import { modelToolName } from '../src/server-mcp/tool-catalog.ts';
import { makeServerRuntime } from '../src/server-runtime.ts';
import { testAgentHome } from './agent-home.ts';
import { startControlledToolMcp } from './controlled-tool-mcp.ts';
import { startMigratedDatabase, type TestDatabase } from './postgres-cluster.ts';
import { captureTopic } from './realtime-capture.ts';

const effectRuntime = makeServerRuntime();
const serverId = 'srv_inventory';
const agentId = 'agt_inventory';
let cluster: TestDatabase;
let connection: HausConnection;
const runtimes: McpRuntime[] = [];
const upstreams: ReturnType<typeof startControlledToolMcp>[] = [];
const updates = captureTopic(mcpUpdatedTopic);

beforeAll(async () => {
    cluster = await startMigratedDatabase();
    connection = await connectHausDatabase(cluster.databaseUrl);
    await connection.db
        .insert(serversTable)
        .values({ id: serverId, displayName: 'Inventory', slug: 'inventory' });
    await connection.db.insert(agentsTable).values({
        id: agentId,
        homeProjectId: await testAgentHome(connection.db, serverId),
        serverId,
        displayName: 'Inventory',
        handle: 'inventory',
        homeTimezone: 'UTC',
    });
});
afterAll(async () => {
    await Promise.all(runtimes.map((runtime) => runtime.close()));
    await Promise.all(upstreams.map((upstream) => upstream.stop()));
    updates.stop();
    await effectRuntime.dispose();
    await connection?.close();
    await cluster?.stop();
});

test('notifications add, remove, and clear tools without Agent activity or grants', async () => {
    const { runtime, upstream, id } = await setup(true);
    await runtime.start();
    await upstream.subscribed();
    await toolsBecome(id, ['echo']);
    upstream.replace(['actions_run']);
    upstream.notify();
    await toolsBecome(id, ['actions_run']);
    await grant(id);
    const before = upstream.lists();
    expect((await runtime.listAgentTools(serverId, agentId)).map((tool) => tool.name)).toEqual([
        modelToolName(id, 'actions_run'),
    ]);
    expect(upstream.lists()).toBe(before);
    await expect(
        runtime.invoke({ agentId, serverId, args: {}, toolName: modelToolName(id, 'actions_run') })
    ).resolves.toMatchObject({ content: [{ text: 'ok', type: 'text' }] });
    upstream.replace([]);
    upstream.notify();
    await toolsBecome(id, []);
    expect(await runtime.listAgentTools(serverId, agentId)).toEqual([]);
    await runtime.close();
});

test('legacy list-changed notifications also refresh without Agent activity', async () => {
    const { runtime, upstream, id } = await setup(false, undefined, true);
    await runtime.start();
    await upstream.subscribed();
    upstream.replace(['legacy_added']);
    upstream.notify();
    await toolsBecome(id, ['legacy_added']);
    await runtime.close();
});

test('renews an ended notification stream and discovers changes missed while offline', async () => {
    const { runtime, upstream, id } = await setup(true);
    await runtime.start();
    await upstream.subscribed();
    upstream.endStreams();
    upstream.replace(['missed_tool']);
    await toolsBecome(id, ['missed_tool']);
    await upstream.subscribed();
    await runtime.close();
});

test('background reconciliation updates legacy servers; failures retain the last inventory', async () => {
    const { runtime, upstream, id } = await setup(false, 100);
    await runtime.start();
    upstream.replace(['new_tool']);
    await toolsBecome(id, ['new_tool']);
    upstream.fail(true);
    await expect(runtime.inventory.refresh(id)).rejects.toMatchObject({ code: 'MCP_UNAVAILABLE' });
    expect(await names(id)).toEqual(['new_tool']);
    await runtime.close();
});

test('revocation during discovery prevents dispatch, and denial names the connection', async () => {
    const { runtime, upstream, id } = await setup(false);
    await grant(id);
    const waiting = Promise.withResolvers<void>();
    upstream.wait(waiting.promise);
    const result = runtime
        .invoke({ agentId, serverId, args: {}, toolName: modelToolName(id, 'echo') })
        .catch((cause) => cause);
    await upstream.listed();
    await connection.db
        .delete(projectMcpConnectionGrantsTable)
        .where(eq(projectMcpConnectionGrantsTable.connectionId, id));
    waiting.resolve();
    expect(await result).toMatchObject({
        code: 'MCP_DENIED',
        message: expect.stringContaining('Server Owner or Admin'),
    });
    expect(upstream.calls).toEqual([]);
    await runtime.close();
});

async function setup(modern: boolean, inventoryIntervalMs?: number, notifications?: boolean) {
    const upstream = startControlledToolMcp(modern, notifications);
    upstreams.push(upstream);
    const id = `mcp_${crypto.randomUUID().slice(0, 16)}`;
    await connection.db.insert(mcpConnectionsTable).values({
        id,
        serverId,
        name: 'Fixture',
        url: upstream.url,
        auth: 'none',
        connected: true,
        headerNames: [],
        tools: ['stale_tool'],
    });
    const runtime = new McpRuntime(connection.db, effectRuntime, { inventoryIntervalMs });
    runtimes.push(runtime);
    await runtime.writeSecret(id, emptySecret());
    return { id, runtime, upstream };
}
async function grant(connectionId: string) {
    await connection.db.insert(projectMcpConnectionGrantsTable).values({
        connectionId,
        projectId: await testAgentHome(connection.db, serverId),
        serverId,
    });
}
async function names(id: string): Promise<string[]> {
    const [row] = await connection.db
        .select({ tools: mcpConnectionsTable.tools })
        .from(mcpConnectionsTable)
        .where(eq(mcpConnectionsTable.id, id));
    return row?.tools ?? [];
}
async function toolsBecome(id: string, expected: string[]) {
    while (JSON.stringify(await names(id)) !== JSON.stringify(expected)) {
        await updates.next((event) => event.serverId === serverId);
    }
}
