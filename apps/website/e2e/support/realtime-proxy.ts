import type { Page, WebSocketRoute } from '@playwright/test';

interface ClientMessage {
    id?: number | string;
    method?: string;
    params?: { input?: unknown; path?: string };
}

export interface ProxiedSubscription {
    id: number | string;
    input: string;
    path: string;
    socket: number;
}

const refusalCodes = {
    FORBIDDEN: -32_003,
    INTERNAL_SERVER_ERROR: -32_603,
    UNAUTHORIZED: -32_001,
} as const;

export type ProxyRefusal = keyof typeof refusalCodes;

export async function installRealtimeProxy(page: Page) {
    const sockets: { client: WebSocketRoute; server: WebSocketRoute }[] = [];
    const subscriptions: ProxiedSubscription[] = [];
    const delivered = new Map<string, unknown[]>();
    const ended = new Set<string>();
    const socketCalls: { path: string; socket: number }[] = [];
    let held: { message: ClientMessage; socket: number }[] = [];
    let holdPaths: ReadonlySet<string> | 'all' = new Set<string>();
    const refusals = new Map<string, ProxyRefusal[]>();
    let duplicateNext: string | null = null;
    let parkNext: { path: string; parked: (() => void) | null } | null = null;

    const forward = (socket: number, message: ClientMessage) => {
        const route = sockets[socket];
        const refusal = message.params?.path
            ? refusals.get(message.params.path)?.shift()
            : undefined;
        if (refusal && message.method === 'subscription') {
            route?.client.send(errorFrame(message.id ?? 0, refusal, message.params?.path ?? ''));
            return;
        }
        route?.server.send(JSON.stringify(message));
    };

    await page.routeWebSocket(/\/trpc/u, (client) => {
        const socket = sockets.length;
        const server = client.connectToServer();
        sockets.push({ client, server });
        client.onMessage((raw) => {
            const messages = parseMessages(raw);
            if (!messages) {
                server.send(raw);
                return;
            }
            for (const message of messages) {
                fromApp(socket, message);
            }
        });
        server.onMessage((raw) => fromServer(socket, raw));
    });

    function fromApp(socket: number, message: ClientMessage) {
        const path = message.params?.path;
        if (message.method === 'subscription' && path && message.id !== undefined) {
            subscriptions.push({
                id: message.id,
                input: JSON.stringify(message.params?.input ?? null),
                path,
                socket,
            });
            if (holdPaths === 'all' || holdPaths.has(path)) {
                held.push({ message, socket });
                return;
            }
        } else if ((message.method === 'mutation' || message.method === 'query') && path) {
            socketCalls.push({ path, socket });
        }
        forward(socket, message);
    }

    function fromServer(socket: number, raw: string | Buffer) {
        const client = sockets[socket]?.client;
        const frame = parseFrame(raw);
        const subscription = subscriptions.find(
            (candidate) => candidate.socket === socket && candidate.id === frame?.id
        );
        if (!(subscription && frame?.result?.type === 'data')) {
            if (!(subscription && ended.has(`${socket}:${subscription.id}`))) {
                client?.send(raw);
            }
            return;
        }
        const key = `${socket}:${subscription.id}`;
        if (ended.has(key)) {
            return;
        }
        delivered.set(key, [...(delivered.get(key) ?? []), frame.result.data]);
        if (parkNext?.path === subscription.path && parkNext.parked === null) {
            parkNext.parked = () => client?.send(raw);
            return;
        }
        client?.send(raw);
        if (parkNext?.path === subscription.path && parkNext.parked) {
            parkNext.parked();
            parkNext = null;
        }
        if (duplicateNext === subscription.path) {
            duplicateNext = null;
            client?.send(raw);
        }
    }

    return {
        deliveredTo: (subscription: ProxiedSubscription) =>
            delivered.get(`${subscription.socket}:${subscription.id}`) ?? [],
        duplicateNext(path: string) {
            duplicateNext = path;
        },
        hold(paths: readonly string[] | 'all') {
            holdPaths = paths === 'all' ? 'all' : new Set(paths);
        },
        inject(subscription: ProxiedSubscription, code: ProxyRefusal) {
            ended.add(`${subscription.socket}:${subscription.id}`);
            sockets[subscription.socket]?.server.send(
                JSON.stringify({ id: subscription.id, method: 'subscription.stop' })
            );
            sockets[subscription.socket]?.client.send(
                errorFrame(subscription.id, code, subscription.path)
            );
        },
        latest(path: string) {
            const found = subscriptions.filter((subscription) => subscription.path === path).at(-1);
            if (!found) {
                throw new Error(`The App never started ${path}.`);
            }
            return found;
        },
        reverseNextPair(path: string) {
            parkNext = { parked: null, path };
        },
        refuse(path: string, codes: readonly ProxyRefusal[]) {
            refusals.set(path, [...codes]);
        },
        release() {
            holdPaths = new Set();
            const due = held;
            held = [];
            for (const { message, socket } of due) {
                forward(socket, message);
            }
        },
        socketCalls,
        socketCount: () => sockets.length,
        subscriptions,
    };
}

export type RealtimeProxy = Awaited<ReturnType<typeof installRealtimeProxy>>;

function errorFrame(id: number | string, code: ProxyRefusal, path: string) {
    const httpStatus = { FORBIDDEN: 403, INTERNAL_SERVER_ERROR: 500, UNAUTHORIZED: 401 }[code];
    return JSON.stringify({
        error: {
            code: refusalCodes[code],
            data: { code, httpStatus, path },
            message: `Injected ${code}`,
        },
        id,
    });
}

function parseMessages(raw: string | Buffer) {
    const text = raw.toString();
    if (!(text.startsWith('{') || text.startsWith('['))) {
        return null;
    }
    const parsed = JSON.parse(text) as ClientMessage | ClientMessage[];
    return (Array.isArray(parsed) ? parsed : [parsed]) satisfies ClientMessage[] | null;
}

function parseFrame(raw: string | Buffer) {
    const text = raw.toString();
    if (!text.startsWith('{')) {
        return null;
    }
    return JSON.parse(text) as { id?: number | string; result?: { data?: unknown; type?: string } };
}
