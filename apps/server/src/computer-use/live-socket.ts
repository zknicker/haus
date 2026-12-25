import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import {
    appProtocolVersion,
    idSchema,
    liveActionSchema,
    liveViewSchema,
    type LiveAction,
    type LiveEvent,
} from '@haus/api';
import { type RawData, WebSocketServer, type WebSocket } from 'ws';
import * as z from 'zod';
import type { HausContext } from '../haus-api/context.ts';
import { findUserById } from '../users/haus-user.ts';
import { liveAccess } from './live-access.ts';

const handshake = z.object({
    version: z.literal(appProtocolVersion),
    token: z.string().min(1).max(8192),
    serverId: idSchema,
    computerId: idSchema,
});
interface Settings {
    createContext(opts: { req: IncomingMessage }): HausContext;
    isAllowedOrigin(origin: string | undefined): boolean;
}

export function startLiveSocket(server: Server, options: Settings) {
    const sockets = new WebSocketServer({
        noServer: true,
        maxPayload: 16384,
        perMessageDeflate: false,
    });
    function upgrade(req: IncomingMessage, socket: Duplex, head: Buffer) {
        if (req.url !== '/trpc/live') {
            return;
        }
        if (!options.isAllowedOrigin(req.headers.origin)) {
            socket.destroy();
            return;
        }
        sockets.handleUpgrade(req, socket, head, (client) =>
            serve(client, options.createContext({ req }))
        );
    }
    server.on('upgrade', upgrade);
    return () => {
        server.off('upgrade', upgrade);
        for (const ws of sockets.clients) {
            ws.terminate();
        }
        sockets.close();
    };
}

function serve(client: WebSocket, ctx: HausContext) {
    const screens = ctx.computerConnections.screens;
    let connection: ReturnType<typeof screens.open> | undefined;
    let lastContact = Date.now();
    let checking = false;
    let validate: (() => Promise<boolean>) | undefined;
    let sizeBeforeOpen: LiveAction | undefined;
    const fail = () => {
        connection?.close();
        client.close(4403, 'Live view unavailable');
    };
    client.on('pong', () => {
        if (client.readyState === 1 && connection) {
            lastContact = Date.now();
            if (!connection.act({ kind: 'keepalive' })) {
                fail();
            }
        }
    });
    const timer = setInterval(() => {
        if (Date.now() - lastContact > 15_000) {
            client.terminate();
            return;
        }
        if (validate && !checking && client.readyState === 1) {
            client.ping();
            checking = true;
            void validate()
                .then((ok) => {
                    if (!ok) {
                        fail();
                    }
                })
                .catch(fail)
                .finally(() => {
                    checking = false;
                });
        }
    }, 5000);
    client.once('close', () => {
        clearInterval(timer);
        connection?.close();
    });
    client.on('error', () => client.terminate());
    client.once('message', (data) => {
        client.on('message', act);
        void connect(data.toString()).catch(fail);
    });
    function deliver(event: LiveEvent) {
        if (client.readyState !== 1) {
            return;
        }
        if (client.bufferedAmount > 4_000_000) {
            client.terminate();
            return;
        }
        client.send(JSON.stringify(event));
        if (event.kind === 'error') {
            client.close();
        }
    }
    function act(data: RawData) {
        try {
            const action = liveActionSchema.parse(JSON.parse(data.toString()));
            if (!connection) {
                sizeBeforeOpen = action.kind === 'resize' ? action : sizeBeforeOpen;
                return;
            }
            if (client.readyState !== 1 || action.kind === 'keepalive' || !connection.act(action)) {
                fail();
            }
        } catch {
            fail();
        }
    }
    async function connect(message: string) {
        const asked: unknown = JSON.parse(message);
        const { computerId, serverId, token } = handshake.parse(asked);
        const view = liveViewSchema.parse(asked);
        const { agentId, surface } = view;
        const identity = await ctx.hausSessions.authenticate(token);
        const member = await findUserById(ctx.hausDb, identity.userId);
        const allowed = async () =>
            (view.surface === 'dev-server' ||
                screens.target(serverId, agentId)?.computerId === computerId) &&
            Boolean(
                await liveAccess(ctx.hausDb, member, { agentId, computerId, serverId, surface })
            );
        const isRunning =
            view.surface !== 'dev-server' ||
            ctx.computerConnections.devServers
                .of(computerId, agentId)
                .some(({ port }) => port === view.port);
        if (!isRunning || !(await allowed()) || client.readyState !== 1) {
            fail();
            return;
        }
        ctx.sessionConnections.track({
            close: fail,
            key: client,
            onClose(listener) {
                client.once('close', listener);
                return () => client.off('close', listener);
            },
            sessionId: identity.sessionId,
            expiresAt: identity.accessTokenExpiresAt,
        });
        validate = allowed;
        if (client.readyState !== 1) {
            return;
        }
        try {
            connection = screens.open(computerId, view, deliver);
        } catch {
            deliver({ kind: 'error', message: 'Live view is busy or the Computer is offline.' });
            return;
        }
        if (sizeBeforeOpen) {
            connection.act(sizeBeforeOpen);
        }
    }
}
