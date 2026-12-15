import { afterAll, beforeAll, expect, test } from 'bun:test';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { mcpUpdatedTopic } from '../src/realtime/topics.ts';
import { cacheAnonymousMcpIcons } from '../src/server-mcp/icon-cache.ts';
import { repairMcpConnectionIcons } from '../src/server-mcp/icon-repair.ts';
import { makeClient } from '../src/server-mcp/mcp-runtime.fixture.ts';
import { createMcpPresetAccount, resolveMcpPresetIcons } from '../src/server-mcp/presets.ts';
import { McpRuntime } from '../src/server-mcp/runtime.ts';
import { disconnectMcpConnection, refreshMcpConnection } from '../src/server-mcp/service.ts';
import { listMcpConnections } from '../src/server-mcp/state.ts';
import { makeServerRuntime } from '../src/server-runtime.ts';
import type { HausUser } from '../src/users/haus-user.ts';
import { createHausClient, type HausClient } from './haus-client.ts';
import { type HausServerHarness, startHausServerHarness } from './haus-server-harness.ts';

const effectRuntime = makeServerRuntime();
const icon = { dark: null, light: 'data:image/png;base64,iVBORw0KGgo=' };
let resolutions = 0;
const resolveIcon = cacheAnonymousMcpIcons(async () => {
    resolutions += 1;
    return icon;
});
let harness: HausServerHarness;
let database: HausConnection;
let owner: HausClient;
let runtime: McpRuntime;
let member: HausUser;
let serverId: string;

beforeAll(async () => {
    harness = await startHausServerHarness();
    database = await connectHausDatabase(harness.databaseUrl);
    owner = createHausClient(harness, await harness.humans.mintSessionToken('branding-owner'));
    serverId = (
        await owner.trpc.server.create.mutate({ displayName: 'Branding', slug: 'branding' })
    ).id;
    const [user] = await harness.sql`select id from users where auth_subject = 'branding-owner'`;
    if (!user?.id) {
        throw new Error('The branding test owner was not saved.');
    }
    member = { id: user.id };
    runtime = new McpRuntime(database.db, effectRuntime, {
        clientFactory: () => Promise.resolve(makeClient('Fulfillment account').client),
    });
});

afterAll(async () => {
    await runtime?.close();
    await effectRuntime.dispose();
    owner?.close();
    await database?.close();
    await harness?.close();
});

test.each([
    ['merchbase-atlas', undefined, 1],
    ['merchbase-fulfillment', undefined, 1],
    ['cloudflare', icon, 0],
    ['kittl', icon, 0],
] as const)(
    '%s keeps its branding through account lifecycle and legacy reads',
    async (preset, catalogIcon, newLookups) => {
        const catalog = await resolveMcpPresetIcons(resolveIcon);
        const recommended = catalog.find((entry) => entry.preset === preset)?.icon;
        expect(recommended).toEqual(catalogIcon);
        const beforeAdd = resolutions;
        const added = await createMcpPresetAccount(database.db, runtime, resolveIcon, member, {
            name: preset,
            preset,
            serverId,
        });
        expect(added).toMatchObject({ connected: false, icon, grants: [], tools: [] });
        expect(resolutions).toBe(beforeAdd + newLookups);
        const input = { connectionId: added.id, serverId };
        expect(await owner.trpc.mcp.list.query({ serverId })).toContainEqual(added);

        const connected = await refreshMcpConnection(
            database.db,
            runtime,
            resolveIcon,
            member,
            input
        );
        expect(connected).toMatchObject({ connected: true, icon });
        const disconnected = await disconnectMcpConnection(database.db, runtime, member, input);
        expect(disconnected).toMatchObject({
            connected: false,
            accountLabel: null,
            icon,
        });
        expect(await owner.trpc.mcp.list.query({ serverId })).toContainEqual(
            expect.objectContaining({ id: added.id, icon, connected: false })
        );

        const refreshed = await refreshMcpConnection(
            database.db,
            runtime,
            async () => null,
            member,
            input
        );
        expect(refreshed.icon).toEqual(icon);

        await harness.sql`update mcp_connections set icon = null, connected = false where id = ${added.id}`;
        const updates = mcpUpdatedTopic.subscribe();
        const announced = updates.next();
        expect((await repairMcpConnectionIcons(database.db, resolveIcon)).repaired).toBe(1);
        expect((await announced).value?.event).toEqual({ serverId });
        await updates.return(undefined);
        expect(await listMcpConnections(database.db, member, serverId)).toContainEqual(
            expect.objectContaining({ id: added.id, icon, connected: false })
        );
        await owner.trpc.mcp.delete.mutate(input);
    }
);
