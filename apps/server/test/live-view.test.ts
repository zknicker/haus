import { afterAll, beforeAll, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import {
    appProtocolVersion,
    liveCommandSchema,
    type LiveSize,
    computerBootstrapProtocolVersion,
    computerProtocolVersion,
} from '@haus/api';
import { testSqlAgentHome } from './agent-home.ts';
import { createOriginWebSocket, createHausClient, type HausClient } from './haus-client.ts';
import { type HausServerHarness, startHausServerHarness } from './haus-server-harness.ts';

let harness: HausServerHarness;
let owner: HausClient;
let member: HausClient;
let serverId: string;
let socket: WebSocket;
const agentId = 'agt_liveview00000000';

const computerId = 'cmp_liveview00000000';
const credential = 'liveview-computer-credential-00000000';
beforeAll(async () => {
    harness = await startHausServerHarness();
    owner = await signIn('cf_liveview_owner');
    member = await signIn('cf_liveview_member');
    serverId = (
        await owner.trpc.server.create.mutate({ displayName: 'Live HQ', slug: 'liveview-hq' })
    ).id;
    await member.trpc.server.create.mutate({
        displayName: 'Member Root',
        slug: 'liveview-member-root',
    });
    const [memberRow] = (await harness.sql`
        select id from users where auth_subject = 'cf_liveview_member'
    `) as { id: string }[];
    await harness.sql`
        insert into server_memberships (id, server_id, user_id, role)
        values ('mem_liveview00000000', ${serverId}, ${memberRow?.id}, 'admin')
    `;
    const [ownerRow] = (await harness.sql`
        select id from users where auth_subject = 'cf_liveview_owner'
    `) as { id: string }[];
    await harness.sql`
        insert into computers (id, server_id, attached_by_user_id, credential_hash)
        values (${computerId}, ${serverId}, ${ownerRow?.id}, ${digest(credential)})
    `;
    const home = await testSqlAgentHome(harness.sql, serverId);
    await harness.sql`insert into agents (id,server_id,kind,handle,display_name,home_timezone,home_project_id, computer_id,desired_runtime_id,desired_model_id)
        values (${agentId},${serverId},'captain','orbit','Orbit','UTC',${home},${computerId},'codex','gpt-5.6-sol')`;
    socket = new WebSocket(computerSocketUrl());
    await opened(socket);
    socket.send(
        JSON.stringify({
            architecture: 'arm64',
            bootstrapProtocolVersion: computerBootstrapProtocolVersion,
            credential,
            health: 'healthy',
            operatingSystem: 'darwin',
            productVersion: '1.0.0',
            protocolVersion: computerProtocolVersion,
            type: 'bootstrap',
            update: {
                detail: null,
                phase: 'idle',
                targetVersion: null,
                updatedAt: '2026-07-28T12:00:00.000Z',
            },
        })
    );
    expect(await message(socket)).toEqual({ mode: 'ordinary', type: 'bootstrap-accepted' });
});

afterAll(async () => {
    socket?.close();
    owner?.close();
    member?.close();
    await harness?.close();
});

async function signIn(subject: string) {
    return createHausClient(harness, await harness.humans.mintSessionToken(subject));
}

function digest(value: string) {
    return createHash('sha256').update(value).digest('hex');
}

function computerSocketUrl() {
    const url = new URL('/computer/attachment', harness.url);
    url.protocol = 'ws:';
    return url;
}

function opened(connection: WebSocket) {
    return new Promise<void>((resolve, reject) => {
        connection.addEventListener('open', () => resolve(), { once: true });
        connection.addEventListener('error', () => reject(new Error('socket failed')), {
            once: true,
        });
    });
}

function message(connection: WebSocket) {
    return new Promise<unknown>((resolve) => {
        connection.addEventListener('message', (event) => resolve(JSON.parse(String(event.data))), {
            once: true,
        });
    });
}

function collectActions() {
    const seen: unknown[] = [];
    let arrived = Promise.withResolvers<void>();
    const collect = (event: MessageEvent) => {
        const command = liveCommandSchema.safeParse(JSON.parse(String(event.data)));
        if (command.success && command.data.action.kind !== 'keepalive') {
            seen.push(command.data.action);
            arrived.resolve();
        }
    };
    socket.addEventListener('message', collect);
    return {
        next: async () => {
            while (seen.length === 0) {
                await arrived.promise;
                arrived = Promise.withResolvers<void>();
            }
            return seen.shift();
        },
        stop: () => socket.removeEventListener('message', collect),
    };
}

function closed(client: WebSocket) {
    return new Promise<void>((done) => {
        if (client.readyState === 3) {
            done();
        }
        client.addEventListener('close', () => done(), { once: true });
    });
}

async function view(
    user: HausClient,
    shown:
        | { surface: 'browser' | 'desktop' }
        | { port: number; size?: LiveSize; surface: 'dev-server' }
) {
    const url = new URL('/trpc/live', harness.url);
    url.protocol = 'ws:';
    const Socket = createOriginWebSocket(harness.appOrigin);
    const ws = new Socket(url);
    await opened(ws);
    ws.send(
        JSON.stringify({
            ...shown,
            agentId,
            computerId,
            serverId,
            version: appProtocolVersion,
            token: user.sessionToken,
        })
    );
    return ws;
}

test('Live is bound to the attaching user, allowed surface and viewing session', async () => {
    const { promise, resolve, reject } = Promise.withResolvers<void>();
    const subscription = owner.trpc.browser.onLive.subscribe(
        { serverId, agentId },
        {
            onData(target) {
                if (target?.phase === 'request' && target.computerId === computerId) {
                    resolve();
                }
            },
            onError: reject,
        }
    );
    socket.send(
        JSON.stringify({
            type: 'live-activity',
            phase: 'request',
            agentId,
            invocationId: 'inv_liveview00000000',
            surface: 'browser',
        })
    );
    await promise;
    subscription.unsubscribe();
    for (const client of [
        await view(member, { surface: 'browser' }),
        await view(owner, { surface: 'desktop' }),
    ]) {
        await closed(client);
    }
    const next = message(socket);
    const client = await view(owner, { surface: 'browser' });
    try {
        const initial = liveCommandSchema.parse(await next);
        expect(initial.action).toEqual({
            kind: 'open',
            view: { agentId, surface: 'browser' },
        });
        const received = message(client);
        const event = { kind: 'frame', format: 'jpeg', width: 10, height: 20, data: 'YWJj' };
        socket.send(
            JSON.stringify({
                type: 'live-result',
                id: 'live_invalid000000',
                event: { kind: 'error', message: 'unexpected' },
            })
        );
        socket.send(JSON.stringify({ type: 'live-result', id: initial.id, event }));
        expect(await received).toEqual(event);
        const command = message(socket);
        client.send(JSON.stringify({ kind: 'take' }));
        expect(await command).toEqual({ ...initial, action: { kind: 'take' } });
        const disconnected = message(socket);
        client.close();
        expect(await disconnected).toEqual({ ...initial, action: { kind: 'close' } });
    } finally {
        client.close();
    }
});

test('a dev server opens only for the attaching user, and only while the Computer lists it', async () => {
    const answer = message(socket);
    socket.send(JSON.stringify({ servers: [{ agentId, port: 5173 }], type: 'dev-servers' }));
    socket.send(JSON.stringify({ type: 'heartbeat-negotiate' }));
    await answer;
    for (const client of [
        await view(member, { port: 5173, surface: 'dev-server' }),
        await view(owner, { port: 5174, surface: 'dev-server' }),
    ]) {
        await closed(client);
    }
    const next = message(socket);
    const client = await view(owner, { port: 5173, surface: 'dev-server' });
    try {
        expect(liveCommandSchema.parse(await next).action).toEqual({
            kind: 'open',
            view: { agentId, port: 5173, surface: 'dev-server' },
        });
    } finally {
        client.close();
    }
});

test('a dev server opens at the size asked for, and follows the last size sent while it opened', async () => {
    const answer = message(socket);
    socket.send(JSON.stringify({ servers: [{ agentId, port: 5173 }], type: 'dev-servers' }));
    socket.send(JSON.stringify({ type: 'heartbeat-negotiate' }));
    await answer;
    const size = { height: 900, scale: 2, width: 700 };
    const actions = collectActions();
    const client = await view(owner, { port: 5173, size, surface: 'dev-server' });
    try {
        client.send(JSON.stringify({ kind: 'resize', ...size, width: 710 }));
        client.send(JSON.stringify({ kind: 'resize', ...size, width: 720 }));
        expect(await actions.next()).toEqual({
            kind: 'open',
            view: { agentId, port: 5173, size, surface: 'dev-server' },
        });
        expect(await actions.next()).toEqual({ kind: 'resize', ...size, width: 720 });
        client.send(JSON.stringify({ kind: 'resize', ...size, scale: 1.5 }));
        expect(await actions.next()).toEqual({ kind: 'resize', ...size, scale: 1.5 });
        client.send(JSON.stringify({ kind: 'resize', ...size, width: 100 }));
        await closed(client);
        expect(await actions.next()).toEqual({ kind: 'close' });
    } finally {
        client.close();
        actions.stop();
    }
});

test('only the attacher can install Live on an enabled Mac and the command carries no user arguments', async () => {
    const device = { computerId, serverId };
    const install = { ...device, action: 'install' as const };
    await expect(owner.trpc.computer.liveSetup.mutate(install)).rejects.toThrow(
        'Turn on Computer use'
    );
    await owner.trpc.computer.setComputerUse.mutate({ ...device, enabled: true });
    try {
        await expect(member.trpc.computer.liveSetup.mutate(install)).rejects.toThrow(
            'Only the person'
        );
        const unexpected = { ...install, command: 'anything' };
        await expect(owner.trpc.computer.liveSetup.mutate(unexpected)).rejects.toThrow();
        for (const action of ['check', 'install'] as const) {
            const next = message(socket);
            await owner.trpc.computer.liveSetup.mutate({ ...device, action });
            expect(await next).toEqual({ type: 'live-setup', action });
        }
    } finally {
        await owner.trpc.computer.setComputerUse.mutate({ ...device, enabled: false });
    }
});
