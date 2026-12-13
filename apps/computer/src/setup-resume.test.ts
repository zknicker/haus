import { expect, test } from 'bun:test';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ServerWebSocket } from 'bun';
import { runCli, session, writeSession } from './setup-resume.test-support.ts';
import { getFreePort } from './test-port.ts';

test('setup does not probe the superseded one-off approval protocol', async () => {
    const dataRoot = await mkdtemp(join(tmpdir(), 'haus-computer-setup-no-legacy-'));
    const requests: string[] = [];
    const peer = Bun.serve({
        fetch(request) {
            requests.push(new URL(request.url).pathname);
            return Response.json({ error: 'missing' }, { status: 404 });
        },
        hostname: '127.0.0.1',
        port: await getFreePort(),
    });

    try {
        const result = await runCli(['setup', '/hq'], {
            HAUS_COMPUTER_DATA_ROOT: dataRoot,
            HAUS_SERVER_ORIGIN: `http://127.0.0.1:${peer.port}`,
        });

        expect(result.exitCode).toBe(1);
        expect(requests).toEqual(['/computer/login']);
    } finally {
        peer.stop(true);
        await rm(dataRoot, { force: true, recursive: true });
    }
});

test('setup resumes an existing attachment without login or migration', async () => {
    const dataRoot = await mkdtemp(join(tmpdir(), 'haus-computer-setup-existing-'));
    const requests: string[] = [];
    const sockets = new Set<ServerWebSocket<undefined>>();
    const peer = Bun.serve({
        fetch(request, server) {
            const url = new URL(request.url);
            if (url.pathname === '/computer/attachment' && server.upgrade(request)) {
                return;
            }
            requests.push(url.pathname);
            if (url.pathname === '/computer/validate') {
                return Response.json({ id: 'cmp_existing123456' });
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
    const origin = `http://127.0.0.1:${peer.port}`;
    try {
        const attachmentRoot = join(dataRoot, 'servers', 'srv_existing_server');
        await mkdir(attachmentRoot, { mode: 0o700, recursive: true });
        await writeFile(
            join(attachmentRoot, 'attachment.json'),
            `${JSON.stringify({
                computerId: 'cmp_existing123456',
                credential: 'existing-credential',
                serverId: 'srv_existing_server',
                serverOrigin: origin,
                slug: 'hq',
            })}\n`,
            { mode: 0o600 }
        );
        const pendingRoot = join(dataRoot, 'pending-attachments');
        await mkdir(pendingRoot, { mode: 0o700, recursive: true });
        await writeFile(
            join(pendingRoot, 'hq.json'),
            `${JSON.stringify({
                credential: 'p'.repeat(43),
                idempotencyKey: `cak_${'i'.repeat(43)}`,
                origin,
                slug: 'hq',
            })}\n`,
            { mode: 0o600 }
        );
        const result = await runCli(['setup', '/hq'], {
            HAUS_COMPUTER_DATA_ROOT: dataRoot,
            HAUS_COMPUTER_ONESHOT: '1',
            HAUS_COMPUTER_USAGE_DISABLED: '1',
            HAUS_SERVER_ORIGIN: origin,
            OTEL_SDK_DISABLED: 'true',
        });

        expect(result.exitCode, result.stderr).toBe(0);
        expect(requests.length).toBeGreaterThan(0);
        expect(requests.every((path) => path === '/computer/validate')).toBe(true);
        await expect(readFile(join(attachmentRoot, 'attachment.json'), 'utf8')).resolves.toContain(
            'existing-credential'
        );
        await expect(stat(join(pendingRoot, 'hq.json'))).rejects.toThrow();
    } finally {
        for (const socket of sockets) {
            socket.close();
        }
        peer.stop(true);
        await rm(dataRoot, { force: true, recursive: true });
    }
});

test('setup adds another Server without replacing the first attachment', async () => {
    const dataRoot = await mkdtemp(join(tmpdir(), 'haus-computer-setup-additive-'));
    const sockets = new Set<ServerWebSocket<undefined>>();
    const attached = new Map([
        ['hq', { computerId: 'cmp_first123456789', serverId: 'srv_first123456789' }],
        ['lab', { computerId: 'cmp_second12345678', serverId: 'srv_second1234567' }],
    ]);
    const peer = Bun.serve({
        async fetch(request, server) {
            const url = new URL(request.url);
            if (url.pathname === '/computer/attachment' && server.upgrade(request)) {
                return;
            }
            if (url.pathname === '/computer/login/complete') {
                return Response.json({ status: 'completed' });
            }
            if (url.pathname === '/computer/attach') {
                const body = (await request.json()) as { slug: string };
                const result = attached.get(body.slug);
                return Response.json({
                    computerId: result?.computerId,
                    idempotent: false,
                    serverId: result?.serverId,
                    slug: body.slug,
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
    const origin = `http://127.0.0.1:${peer.port}`;
    try {
        await writeSession(dataRoot, { ...session, origin });
        for (const slug of ['hq', 'lab']) {
            const result = await runCli(['setup', `/${slug}`], {
                HAUS_COMPUTER_DATA_ROOT: dataRoot,
                HAUS_COMPUTER_ONESHOT: '1',
                HAUS_COMPUTER_USAGE_DISABLED: '1',
                HAUS_SERVER_ORIGIN: origin,
            });
            expect(result.exitCode, result.stderr).toBe(0);
        }

        await expect(
            stat(join(dataRoot, 'servers', 'srv_first123456789', 'attachment.json'))
        ).resolves.toBeTruthy();
        await expect(
            stat(join(dataRoot, 'servers', 'srv_second1234567', 'attachment.json'))
        ).resolves.toBeTruthy();
        await expect(
            stat(join(dataRoot, 'servers', 'srv_first123456789', 'attachment.json'))
        ).resolves.toBeTruthy();
    } finally {
        for (const socket of sockets) {
            socket.close();
        }
        peer.stop(true);
        await rm(dataRoot, { force: true, recursive: true });
    }
});
