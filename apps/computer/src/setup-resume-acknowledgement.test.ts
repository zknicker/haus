import { expect, test } from 'bun:test';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ServerWebSocket } from 'bun';
import { type StoredSession, runCli, session, writeSession } from './setup-resume.test-support.ts';
import { getFreePort } from './test-port.ts';

test('setup retries a durable login acknowledgement after attachment persistence', async () => {
    const dataRoot = await mkdtemp(join(tmpdir(), 'haus-computer-setup-ack-retry-'));
    const sockets = new Set<ServerWebSocket<undefined>>();
    let completionAttempts = 0;
    let origin = '';
    const refreshedSession: StoredSession = {
        accessToken: `gcl_at_${'c'.repeat(43)}`,
        accessTokenExpiresAt: new Date(Date.now() + 60_000).toISOString(),
        origin: '',
        refreshToken: `gcl_rt_${'d'.repeat(43)}`,
        refreshTokenExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        sessionId: session.sessionId,
    };
    const peer = Bun.serve({
        async fetch(request, server) {
            const url = new URL(request.url);
            if (url.pathname === '/computer/attachment' && server.upgrade(request)) {
                return;
            }
            if (url.pathname === '/computer/login/complete') {
                completionAttempts += 1;
                const body = (await request.json()) as { accessToken: string };
                await expect(
                    stat(join(dataRoot, 'servers', 'srv_ack_server', 'attachment.json'))
                ).resolves.toBeTruthy();
                if (completionAttempts === 1) {
                    expect(body.accessToken).toBe(session.accessToken);
                    return Response.json({ error: 'temporary failure' }, { status: 503 });
                }
                if (body.accessToken !== refreshedSession.accessToken) {
                    return Response.json({ error: 'expired access token' }, { status: 401 });
                }
                return Response.json({ status: 'completed' });
            }
            if (url.pathname === '/computer/login/refresh') {
                return Response.json({
                    ...refreshedSession,
                    origin,
                    status: 'refreshed',
                });
            }
            if (url.pathname === '/computer/validate') {
                return Response.json({ id: 'cmp_ack1234567890' });
            }
            if (url.pathname === '/computer/attach') {
                return Response.json({
                    computerId: 'cmp_ack1234567890',
                    idempotent: false,
                    serverId: 'srv_ack_server',
                    slug: 'hq',
                });
            }
            return new Response('missing', { status: 404 });
        },
        hostname: '127.0.0.1',
        port: await getFreePort(),
        websocket: {
            message(socket, message) {
                sockets.add(socket);
                const frame = JSON.parse(String(message)) as { type?: string };
                if (frame.type === 'bootstrap') {
                    socket.send(JSON.stringify({ mode: 'ordinary', type: 'bootstrap-accepted' }));
                }
            },
        },
    });
    origin = `http://127.0.0.1:${peer.port}`;
    try {
        await writeSession(dataRoot, { ...session, origin });
        const first = await runCli(['setup', '/hq'], {
            HAUS_COMPUTER_DATA_ROOT: dataRoot,
            HAUS_COMPUTER_ONESHOT: '1',
            HAUS_COMPUTER_USAGE_DISABLED: '1',
            HAUS_SERVER_ORIGIN: origin,
        });
        expect(first.exitCode).toBe(1);
        await expect(
            stat(join(dataRoot, 'servers', 'srv_ack_server', 'attachment.json'))
        ).resolves.toBeTruthy();
        await expect(stat(join(dataRoot, 'pending-attachments', 'hq.json'))).resolves.toBeTruthy();
        await writeSession(dataRoot, {
            ...session,
            accessTokenExpiresAt: new Date(Date.now() - 1000).toISOString(),
            origin,
        });

        const retry = await runCli(['setup', '/hq'], {
            HAUS_COMPUTER_DATA_ROOT: dataRoot,
            HAUS_COMPUTER_ONESHOT: '1',
            HAUS_COMPUTER_USAGE_DISABLED: '1',
            HAUS_SERVER_ORIGIN: origin,
        });
        expect(retry.exitCode, retry.stderr).toBe(0);
        expect(completionAttempts).toBe(2);
        await expect(stat(join(dataRoot, 'pending-attachments', 'hq.json'))).rejects.toThrow();
    } finally {
        for (const socket of sockets) {
            socket.close();
        }
        peer.stop(true);
        await rm(dataRoot, { force: true, recursive: true });
    }
});
