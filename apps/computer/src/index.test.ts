import { afterEach, expect, test } from 'bun:test';
import { mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { computerProtocolVersion } from '@haus/api';
import { computerVersion } from './build-identity.ts';
import {
    dataRoots,
    releaseSpawned,
    runCli,
    spawned,
    waitForFile,
} from './index-processes.test-support.ts';

const entrypoint = fileURLToPath(new URL('./index.ts', import.meta.url));

afterEach(releaseSpawned);

test('setup signs in, stores only a Server credential, and reruns by validation', async () => {
    const dataRoot = await mkdtemp(join(tmpdir(), 'haus-computer-test-'));
    dataRoots.add(dataRoot);
    const browserBin = join(dataRoot, 'browser-bin');
    const browserMarker = join(dataRoot, 'browser-opened.txt');
    await mkdir(browserBin, { recursive: true });
    const opener = '#!/bin/sh\nprintf \'%s\' "$1" > "$HAUS_BROWSER_OPEN_MARKER"\n';
    await writeFile(join(browserBin, 'open'), opener, { mode: 0o755 });
    await writeFile(join(browserBin, 'xdg-open'), opener, { mode: 0o755 });
    const requests: string[] = [];
    const socketFrames: unknown[] = [];
    const peer = Bun.serve({
        hostname: '127.0.0.1',
        async fetch(request, server) {
            const url = new URL(request.url);
            requests.push(`${request.method} ${url.pathname}`);
            if (url.pathname === '/computer/attachment') {
                if (server.upgrade(request)) {
                    return;
                }
                return new Response('upgrade failed', { status: 500 });
            }
            if (url.pathname === '/computer/login' && request.method === 'POST') {
                return Response.json({
                    deviceCode: 'd'.repeat(43),
                    expiresAt: new Date(Date.now() + 60_000).toISOString(),
                    pollingIntervalMs: 1,
                    userCode: 'ABCD-EFGH',
                    verificationUrl: `${url.origin}/computer/login?code=ABCD-EFGH`,
                });
            }
            if (url.pathname === '/computer/login/poll') {
                return Response.json({
                    accessToken: `gcl_at_${'a'.repeat(43)}`,
                    accessTokenExpiresAt: new Date(Date.now() + 60_000).toISOString(),
                    origin: url.origin,
                    refreshToken: `gcl_rt_${'b'.repeat(43)}`,
                    refreshTokenExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
                    sessionId: 'cls_1234567890123456',
                    status: 'approved',
                });
            }
            if (url.pathname === '/computer/attach') {
                return Response.json({
                    computerId: 'cmp_1234567890123456',
                    idempotent: false,
                    serverId: 'srv_test',
                    slug: 'hq',
                });
            }
            if (url.pathname === '/computer/login/complete') {
                return Response.json({ status: 'completed' });
            }
            if (url.pathname === '/computer/validate') {
                return Response.json({ id: 'cmp_1234567890123456' });
            }
            return new Response('missing', { status: 404 });
        },
        port: 0,
        websocket: {
            message(socket, message) {
                const frame = JSON.parse(String(message)) as { type?: string };
                socketFrames.push(frame);
                if (frame.type === 'bootstrap') {
                    socket.send(JSON.stringify({ mode: 'ordinary', type: 'bootstrap-accepted' }));
                }
            },
        },
    });
    try {
        const environment = {
            ...process.env,
            HAUS_BROWSER_OPEN_MARKER: browserMarker,
            HAUS_COMPUTER_DATA_ROOT: dataRoot,
            HAUS_COMPUTER_ONESHOT: '1',
            HAUS_COMPUTER_USAGE_DISABLED: '1',
            HAUS_SERVER_ORIGIN: `http://127.0.0.1:${peer.port}`,
            PATH: `${browserBin}:${process.env.PATH ?? ''}`,
        };
        await runCli(environment);
        expect(await waitForFile(browserMarker)).toBe(
            `http://127.0.0.1:${peer.port}/computer/login?code=ABCD-EFGH`
        );
        const attachmentRoot = join(dataRoot, 'servers', 'srv_test');
        const attachmentPath = join(dataRoot, 'servers', 'srv_test', 'attachment.json');
        const attachment = JSON.parse(await readFile(attachmentPath, 'utf8')) as Record<
            string,
            string
        >;
        expect(attachment).toMatchObject({
            computerId: 'cmp_1234567890123456',
            serverOrigin: `http://127.0.0.1:${peer.port}`,
            serverId: 'srv_test',
            slug: 'hq',
        });
        expect(attachment.credential).toHaveLength(43);
        expect((await stat(attachmentPath)).mode & 0o777).toBe(0o600);
        expect(socketFrames[0]).toMatchObject({
            bootstrapProtocolVersion: 1,
            productVersion: computerVersion,
            protocolVersion: computerProtocolVersion,
            type: 'bootstrap',
            update: { phase: 'idle' },
        });
        expect(socketFrames[0]).not.toHaveProperty('name');
        const reportFrame = socketFrames.find(
            (frame) =>
                typeof frame === 'object' &&
                frame !== null &&
                'type' in frame &&
                frame.type === 'report'
        );
        expect(reportFrame).toMatchObject({
            agents: [],
            inventory: { name: expect.any(String) },
            type: 'report',
        });

        await writeFile(
            join(attachmentRoot, 'terminal-unlinked.json'),
            JSON.stringify({
                computerId: attachment.computerId,
                reason: 'computer_machine_unlinked',
            })
        );
        await runCli(environment);
        expect(
            await stat(join(attachmentRoot, 'terminal-unlinked.json')).catch(() => null)
        ).toBeNull();
        expect(requests).not.toContain('POST /computer/setup');
        expect(requests.filter((request) => request === 'POST /computer/attach')).toHaveLength(1);
        expect(requests.filter((request) => request === 'POST /computer/validate')).toHaveLength(3);
    } finally {
        peer.stop(true);
    }
});

test('login exchanges a device grant and atomically stores an origin-bound session', async () => {
    const dataRoot = await mkdtemp(join(tmpdir(), 'haus-computer-login-test-'));
    dataRoots.add(dataRoot);
    const requests: string[] = [];
    let polls = 0;
    const peer = Bun.serve({
        hostname: '127.0.0.1',
        async fetch(request) {
            const url = new URL(request.url);
            requests.push(`${request.method} ${url.pathname}`);
            if (url.pathname === '/computer/login' && request.method === 'POST') {
                expect(await request.json()).toEqual({ origin: url.origin });
                return Response.json({
                    deviceCode: 'd'.repeat(43),
                    expiresAt: new Date(Date.now() + 60_000).toISOString(),
                    pollingIntervalMs: 1,
                    userCode: 'ABCD-EFGH',
                    verificationUrl: `${url.origin}/computer/login?code=ABCD-EFGH`,
                });
            }
            if (url.pathname === '/computer/login/poll' && request.method === 'POST') {
                polls += 1;
                if (polls === 1) {
                    return Response.json({ pollingIntervalMs: 1, status: 'pending' });
                }
                return Response.json({
                    accessToken: 'gcl_at_access-token',
                    accessTokenExpiresAt: new Date(Date.now() + 60_000).toISOString(),
                    origin: url.origin,
                    refreshToken: 'gcl_rt_refresh-token',
                    refreshTokenExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
                    sessionId: 'cls_1234567890123456',
                    status: 'approved',
                });
            }
            if (url.pathname === '/computer/login/complete' && request.method === 'POST') {
                const session = JSON.parse(
                    await readFile(join(dataRoot, 'login.json'), 'utf8')
                ) as Record<string, string>;
                expect(session.accessToken).toBe('gcl_at_access-token');
                expect(await request.json()).toEqual({ accessToken: 'gcl_at_access-token' });
                return Response.json({ status: 'completed' });
            }
            return new Response('missing', { status: 404 });
        },
        port: 0,
    });
    try {
        const child = Bun.spawn(['bun', entrypoint, 'login'], {
            env: {
                ...process.env,
                HAUS_COMPUTER_DATA_ROOT: dataRoot,
                HAUS_COMPUTER_DISABLE_BROWSER_OPEN: '1',
                HAUS_SERVER_ORIGIN: `http://127.0.0.1:${peer.port}`,
            },
            stderr: 'pipe',
            stdout: 'pipe',
        });
        spawned.add(child);
        const [exitCode, stdout, stderr] = await Promise.all([
            child.exited,
            new Response(child.stdout).text(),
            new Response(child.stderr).text(),
        ]);
        expect(exitCode, stderr).toBe(0);
        expect(stdout).toContain('Verification URL:');
        expect(stdout).toContain('User code: ABCD-EFGH');
        expect(stdout).toContain('Haus Computer signed in.');
        expect(stdout).not.toContain('press Enter');
        expect(requests).toEqual([
            'POST /computer/login',
            'POST /computer/login/poll',
            'POST /computer/login/poll',
            'POST /computer/login/complete',
        ]);

        const sessionPath = join(dataRoot, 'login.json');
        const session = JSON.parse(await readFile(sessionPath, 'utf8')) as Record<string, string>;
        expect(session).toMatchObject({
            accessToken: 'gcl_at_access-token',
            origin: `http://127.0.0.1:${peer.port}`,
            refreshToken: 'gcl_rt_refresh-token',
            sessionId: 'cls_1234567890123456',
        });
        expect(typeof session.accessTokenExpiresAt).toBe('string');
        expect(typeof session.refreshTokenExpiresAt).toBe('string');
        expect(session).not.toHaveProperty('status');
        expect(session).not.toHaveProperty('deviceCode');
        expect(session).not.toHaveProperty('userCode');
        expect((await stat(dataRoot)).mode & 0o777).toBe(0o700);
        expect((await stat(sessionPath)).mode & 0o777).toBe(0o600);
    } finally {
        peer.stop(true);
    }
});
