import { describe, expect, test } from 'bun:test';
import { realtimeMarkHeader } from '@haus/api/realtime-changes';
import { createHausConnection, refreshHausSession } from './haus-connection.ts';

interface Frame {
    id: number | string;
    method?: string;
    params?: { path?: string };
}

class FakeSocket extends EventTarget {
    static readonly CONNECTING = 0;
    static readonly OPEN = 1;
    static readonly CLOSING = 2;
    static readonly CLOSED = 3;
    static last: FakeSocket | null = null;
    binaryType = 'blob';
    readyState = FakeSocket.CONNECTING;
    readonly sent: Frame[] = [];

    constructor(readonly url: string) {
        super();
        FakeSocket.last = this;
        setTimeout(() => {
            this.readyState = FakeSocket.OPEN;
            this.dispatchEvent(new Event('open'));
        });
    }

    send(payload: string) {
        const parsed = JSON.parse(payload) as Frame | Frame[];
        this.sent.push(...(Array.isArray(parsed) ? parsed : [parsed]));
    }

    close() {
        if (this.readyState === FakeSocket.CLOSED) {
            return;
        }
        this.readyState = FakeSocket.CLOSED;
        setTimeout(() => this.dispatchEvent(new Event('close')));
    }

    receive(frame: unknown) {
        this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(frame) }));
    }
}

async function until<T>(read: () => T | undefined) {
    for (let attempt = 0; attempt < 100; attempt += 1) {
        const value = read();
        if (value !== undefined) {
            return value;
        }
        await new Promise((resolve) => setTimeout(resolve, 1));
    }
    throw new Error('Timed out waiting for the socket.');
}

describe('Haus connection', () => {
    test('a session refresh never takes over a live subscription on the shared socket', async () => {
        FakeSocket.last = null;
        const connection = createHausConnection({
            hearAnswer: () => undefined,
            onConnectionState: () => undefined,
            origin: 'http://localhost:1',
            productVersion: 'test',
            readAccessToken: async () => 'token-1',
            WebSocket: FakeSocket as unknown as typeof WebSocket,
        });
        const received: unknown[] = [];
        const subscription = connection.client.chat.onMessageCreated.subscribe(
            { serverId: 'srv_1' },
            { onData: (event) => received.push(event) }
        );
        const socket = await until(() => FakeSocket.last ?? undefined);
        const stream = await until(() =>
            socket.sent.find((frame) => frame.method === 'subscription')
        );
        socket.receive({ id: stream.id, result: { type: 'started' } });
        await until(() => (connection.wsClient.connection?.state === 'open' ? true : undefined));

        const refreshed = refreshHausSession(connection, 'token-2');
        const refresh = await until(() =>
            socket.sent.find((frame) => frame.params?.path === 'session.refresh')
        );
        expect(refresh.id).not.toBe(stream.id);
        socket.receive({ id: refresh.id, result: { data: { ok: true }, type: 'data' } });
        await refreshed;

        socket.receive({ id: stream.id, result: { data: { messageId: 'msg_1' }, type: 'data' } });
        expect(received).toEqual([{ messageId: 'msg_1' }]);

        subscription.unsubscribe();
        await connection.wsClient.close();
    });

    test('a read that can wait on a Mac or GitHub is sent alone; the rest share a request', async () => {
        const asked: string[] = [];
        const server = Bun.serve({
            fetch: (request) => {
                const { pathname, searchParams } = new URL(request.url);
                asked.push(pathname);
                const answer = { result: { data: [] } };
                return Response.json(
                    searchParams.has('batch') ? pathname.split(',').map(() => answer) : answer,
                    { headers: { [realtimeMarkHeader]: 'one:7' } }
                );
            },
            port: 0,
        });
        const heard: unknown[] = [];
        const connection = createHausConnection({
            hearAnswer: (_answer, mark) => heard.push(mark),
            onConnectionState: () => undefined,
            origin: server.url.origin,
            productVersion: 'test',
            readAccessToken: async () => null,
            WebSocket: FakeSocket as unknown as typeof WebSocket,
        });
        const input = { serverId: 'srv_1' };

        await Promise.all([
            connection.client.chat.list.query(input),
            connection.client.repo.reachable.query({ ...input, owner: 'haus' }),
            connection.client.member.list.query(input),
        ]);

        expect(asked.sort()).toEqual(['/trpc/chat.list,member.list', '/trpc/repo.reachable']);
        expect(heard).toEqual([
            { process: 'one', sequence: 7 },
            { process: 'one', sequence: 7 },
            { process: 'one', sequence: 7 },
        ]);
        await connection.wsClient.close();
        await server.stop();
    });

    test('a socket reconnect after session refreshes resubscribes every live subscription', async () => {
        FakeSocket.last = null;
        const connection = createHausConnection({
            hearAnswer: () => undefined,
            onConnectionState: () => undefined,
            origin: 'http://localhost:1',
            productVersion: 'test',
            readAccessToken: async () => 'token-1',
            WebSocket: FakeSocket as unknown as typeof WebSocket,
        });
        const subscriptions = [
            connection.client.server.onUpdated.subscribe({ serverId: 'srv_1' }, {}),
            connection.client.member.onUpdated.subscribe({ serverId: 'srv_1' }, {}),
        ];
        const first = await until(() => FakeSocket.last ?? undefined);
        await until(() => (connection.wsClient.connection?.state === 'open' ? true : undefined));
        for (const frame of first.sent.filter((sent) => sent.method === 'subscription')) {
            first.receive({ id: frame.id, result: { type: 'started' } });
        }
        for (const token of ['token-2', 'token-3']) {
            const refreshed = refreshHausSession(connection, token);
            const refresh = await until(() =>
                first.sent.find((frame) => frame.params?.path === 'session.refresh')
            );
            first.receive({ id: refresh.id, result: { data: { ok: true }, type: 'data' } });
            await refreshed;
            first.sent.length = 0;
        }

        first.close();
        const second = await until(() =>
            FakeSocket.last === first ? undefined : (FakeSocket.last ?? undefined)
        );
        const resent = await until(() => {
            const paths = second.sent
                .filter((frame) => frame.method === 'subscription')
                .map((frame) => frame.params?.path);
            return paths.length === 2 ? paths.sort() : undefined;
        });
        expect(resent).toEqual(['member.onUpdated', 'server.onUpdated']);

        for (const subscription of subscriptions) {
            subscription.unsubscribe();
        }
        await connection.wsClient.close();
    });
});
