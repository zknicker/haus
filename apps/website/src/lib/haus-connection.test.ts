import { afterEach, describe, expect, test } from 'bun:test';
import type { ServerWebSocket } from 'bun';
import { createHausConnection, refreshHausSession } from './haus-connection.ts';

interface Frame {
    id: number | string;
    method?: string;
    params?: { path?: string };
}

interface Socket {
    close(): void;
    frame(match: (frame: Frame) => boolean): Promise<Frame>;
    reply(frame: unknown): void;
}

const servers: { stop(force: boolean): void }[] = [];
afterEach(() => {
    for (const server of servers.splice(0)) {
        server.stop(true);
    }
});

describe('Haus connection', () => {
    test('a session refresh never takes over a live subscription on the shared socket', async () => {
        const server = startSocketServer();
        const connection = connect(server.origin);
        const received: unknown[] = [];
        const subscription = connection.client.chat.onMessageCreated.subscribe(
            { serverId: 'srv_1' },
            { onData: (event) => received.push(event) }
        );
        const socket = await server.nextSocket();
        const stream = await socket.frame((frame) => frame.method === 'subscription');
        socket.reply({ id: stream.id, result: { type: 'started' } });

        const refreshed = refreshHausSession(connection, 'token-2');
        const refresh = await socket.frame((frame) => frame.params?.path === 'session.refresh');
        expect(refresh.id).not.toBe(stream.id);
        socket.reply({ id: refresh.id, result: { data: { ok: true }, type: 'data' } });
        await refreshed;

        const delivered = Promise.withResolvers<void>();
        const done = connection.client.chat.onMessageCreated.subscribe(
            { serverId: 'srv_2' },
            { onStarted: () => delivered.resolve() }
        );
        const marker = await socket.frame(
            (frame) => frame.method === 'subscription' && frame.id !== stream.id
        );
        socket.reply({ id: stream.id, result: { data: { messageId: 'msg_1' }, type: 'data' } });
        socket.reply({ id: marker.id, result: { type: 'started' } });
        await delivered.promise;
        expect(received).toEqual([{ messageId: 'msg_1' }]);

        done.unsubscribe();
        subscription.unsubscribe();
        await connection.wsClient.close();
    });

    test('a socket reconnect after session refreshes resubscribes every live subscription', async () => {
        const server = startSocketServer();
        const connection = connect(server.origin);
        const subscriptions = [
            connection.client.server.onUpdated.subscribe({ serverId: 'srv_1' }, {}),
            connection.client.member.onUpdated.subscribe({ serverId: 'srv_1' }, {}),
        ];
        const first = await server.nextSocket();
        for (const path of ['server.onUpdated', 'member.onUpdated']) {
            const frame = await first.frame((sent) => sent.params?.path === path);
            first.reply({ id: frame.id, result: { type: 'started' } });
        }
        for (const token of ['token-2', 'token-3']) {
            const refreshed = refreshHausSession(connection, token);
            const refresh = await first.frame((frame) => frame.params?.path === 'session.refresh');
            first.reply({ id: refresh.id, result: { data: { ok: true }, type: 'data' } });
            await refreshed;
        }

        const reconnected = server.nextSocket();
        first.close();
        const second = await reconnected;
        const resent = await Promise.all(
            ['member.onUpdated', 'server.onUpdated'].map((path) =>
                second.frame(
                    (frame) => frame.method === 'subscription' && frame.params?.path === path
                )
            )
        );
        expect(resent.map((frame) => frame.params?.path)).toEqual([
            'member.onUpdated',
            'server.onUpdated',
        ]);

        for (const subscription of subscriptions) {
            subscription.unsubscribe();
        }
        await connection.wsClient.close();
    });
});

function connect(origin: string) {
    return createHausConnection({
        onConnectionState: () => undefined,
        origin,
        productVersion: 'test',
        readAccessToken: async () => 'token-1',
    });
}

function startSocketServer() {
    const waiting: ((socket: Socket) => void)[] = [];
    const sockets = new WeakMap<ServerWebSocket<unknown>, { frames: Frame[]; wake: () => void }>();
    const server = Bun.serve({
        fetch: (request, bun) =>
            bun.upgrade(request) ? undefined : new Response('Upgrade required', { status: 426 }),
        port: 0,
        websocket: {
            message(ws, payload) {
                const parsed = JSON.parse(String(payload)) as Frame | Frame[];
                const state = sockets.get(ws);
                state?.frames.push(...(Array.isArray(parsed) ? parsed : [parsed]));
                state?.wake();
            },
            open(ws) {
                let wakers: (() => void)[] = [];
                const state = {
                    frames: [] as Frame[],
                    wake: () => {
                        const woken = wakers;
                        wakers = [];
                        for (const wake of woken) {
                            wake();
                        }
                    },
                };
                sockets.set(ws, state);
                const seen = new Set<Frame>();
                const socket: Socket = {
                    close: () => ws.close(),
                    async frame(match) {
                        for (;;) {
                            const found = state.frames.find(
                                (frame) => !seen.has(frame) && match(frame)
                            );
                            if (found) {
                                seen.add(found);
                                return found;
                            }
                            await new Promise<void>((resolve) => wakers.push(resolve));
                        }
                    },
                    reply: (frame) => ws.send(JSON.stringify(frame)),
                };
                waiting.shift()?.(socket);
            },
        },
    });
    servers.push(server);
    return {
        nextSocket: () => new Promise<Socket>((resolve) => waiting.push(resolve)),
        origin: `http://localhost:${server.port}`,
    };
}
