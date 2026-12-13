import { afterAll, beforeAll, expect, test } from 'bun:test';
import { appProtocolVersion } from '@haus/api';
import { createTRPCClient, createWSClient, wsLink } from '@trpc/client';
import type { HausRouter } from '../src/haus-api/router.ts';
import { socketSessionExpiredCloseCode } from '../src/haus-api/socket-session.ts';
import {
    createHausClient,
    createOriginWebSocket,
    type HausClient,
    type SocketConnectionParams,
} from './haus-client.ts';
import { type HausServerHarness, startHausServerHarness } from './haus-server-harness.ts';

let harness: HausServerHarness;
let serverId: string;
const owner = 'user_cf_socket_owner';
const sockets: SocketClient[] = [];
const httpClients: HausClient[] = [];

beforeAll(async () => {
    harness = await startHausServerHarness();
    const client = createHausClient(harness, await harness.humans.mintSessionToken(owner));
    httpClients.push(client);
    serverId = (await client.trpc.server.create.mutate({ displayName: 'Socket', slug: 'socket' }))
        .id;
});

afterAll(async () => {
    for (const socket of sockets) {
        socket.close();
    }
    for (const client of httpClients) {
        client.close();
    }
    await harness.close();
});

test('a rotated token for the same session replaces the old one in place', async () => {
    const socket = openSocket(await harness.humans.mintSessionToken(owner));
    await subscribeStarted(socket);

    await expect(
        socket.trpc.session.refresh.mutate({
            sessionToken: await harness.humans.mintSessionToken(owner, {
                accessLifetimeSeconds: 1,
            }),
        })
    ).resolves.toEqual({ ok: true });

    await subscribeStarted(socket);
    expect(socket.opens).toBe(1);
    expect(await socket.nextClose()).toBe(socketSessionExpiredCloseCode);
});

test('a token for another user never replaces the socket session', async () => {
    const socket = openSocket(
        await harness.humans.mintSessionToken(owner, { accessLifetimeSeconds: 1 })
    );
    await subscribeStarted(socket);

    await expect(
        socket.trpc.session.refresh.mutate({
            sessionToken: await harness.humans.mintSessionToken('user_cf_intruder'),
        })
    ).rejects.toMatchObject({ data: { code: 'FORBIDDEN' } });

    expect(await socket.nextClose()).toBe(socketSessionExpiredCloseCode);
});

test('a token from another Haus session of the same user is refused too', async () => {
    const socket = openSocket(await harness.humans.mintSessionToken(owner));
    await subscribeStarted(socket);

    await expect(
        socket.trpc.session.refresh.mutate({
            sessionToken: await harness.humans.mintSessionToken(owner, { newSession: true }),
        })
    ).rejects.toMatchObject({ data: { code: 'FORBIDDEN' } });
});

test('an expired token is refused', async () => {
    const socket = openSocket(await harness.humans.mintSessionToken(owner));
    await subscribeStarted(socket);

    await expect(
        socket.trpc.session.refresh.mutate({
            sessionToken: await harness.humans.mintExpiredSessionToken(owner),
        })
    ).rejects.toMatchObject({ data: { code: 'UNAUTHORIZED' } });
});

test('a socket with no verified session has nothing to refresh', async () => {
    const socket = openSocket(null);

    await expect(
        socket.trpc.session.refresh.mutate({
            sessionToken: await harness.humans.mintSessionToken(owner),
        })
    ).rejects.toMatchObject({ data: { code: 'CONFLICT' } });
});

test('refresh is refused over HTTP', async () => {
    const client = createHausClient(harness, await harness.humans.mintSessionToken(owner));
    httpClients.push(client);

    await expect(
        client.trpc.session.refresh.mutate({
            sessionToken: await harness.humans.mintSessionToken(owner),
        })
    ).rejects.toMatchObject({ data: { code: 'BAD_REQUEST' } });
});

interface SocketClient {
    close(): void;
    nextClose(): Promise<number>;
    readonly opens: number;
    trpc: ReturnType<typeof createTRPCClient<HausRouter>>;
}

function openSocket(sessionToken: string | null) {
    const closeWaiters: ((code: number) => void)[] = [];
    const connection = { opens: 0 };
    const wsClient = createWSClient({
        WebSocket: createOriginWebSocket(harness.appOrigin),
        connectionParams: () => {
            const params: SocketConnectionParams = {
                appProtocolVersion: String(appProtocolVersion),
                productVersion: 'test',
            };
            if (sessionToken) {
                params.sessionToken = sessionToken;
            }
            return params;
        },
        onClose: (event) => {
            const code = event?.code ?? 0;
            for (const resolve of closeWaiters.splice(0)) {
                resolve(code);
            }
        },
        onOpen: () => {
            connection.opens += 1;
        },
        url: new URL('/trpc', harness.url.toString().replace(/^http/u, 'ws')).toString(),
    });
    const client: SocketClient = {
        close: () => {
            void wsClient.close();
        },
        nextClose: () => new Promise((resolve) => closeWaiters.push(resolve)),
        get opens() {
            return connection.opens;
        },
        trpc: createTRPCClient<HausRouter>({ links: [wsLink({ client: wsClient })] }),
    };
    sockets.push(client);
    return client;
}

function subscribeStarted(client: SocketClient) {
    const started = Promise.withResolvers<void>();
    const subscription = client.trpc.server.onUpdated.subscribe(
        { serverId },
        {
            onError: (error) => started.reject(error),
            onStarted: () => {
                subscription.unsubscribe();
                started.resolve();
            },
        }
    );
    return started.promise;
}
