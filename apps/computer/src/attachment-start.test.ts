import { afterEach, expect, test } from 'bun:test';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ServerWebSocket } from 'bun';
import { untilFileEvent } from './file-events.test-support.ts';
import { dataRoots, firstOf, releaseSpawned, spawned } from './index-processes.test-support.ts';

const entrypoint = fileURLToPath(new URL('./index.ts', import.meta.url));

afterEach(releaseSpawned);

test('resident start parks a terminally unlinked attachment instead of retrying', async () => {
    const dataRoot = await mkdtemp(join(tmpdir(), 'haus-computer-test-'));
    dataRoots.add(dataRoot);
    const serverId = 'srv_oldoldoldoldold1';
    const attachmentRoot = join(dataRoot, 'servers', serverId);
    await mkdir(attachmentRoot, { recursive: true });
    let validations = 0;
    const rejected = Promise.withResolvers<void>();
    const nextSweep = Promise.withResolvers<void>();
    const witnessId = 'srv_witness123456789';
    const peer = Bun.serve({
        hostname: '127.0.0.1',
        async fetch(request) {
            if (new URL(request.url).pathname === '/computer/validate') {
                const body = (await request.json()) as { serverId: string };
                if (body.serverId === witnessId) {
                    nextSweep.resolve();
                    return new Response('witness', { status: 500 });
                }
                validations += 1;
                rejected.resolve();
                return Response.json(
                    {
                        code: 'computer_machine_unlinked',
                        error: 'Computer credential was rejected.',
                    },
                    { status: 403 }
                );
            }
            return new Response('missing', { status: 404 });
        },
        port: 0,
    });
    await writeFile(
        join(attachmentRoot, 'attachment.json'),
        JSON.stringify({
            computerId: 'cmp_oldoldoldoldold1',
            credential: 'old-credential',
            serverId,
            serverOrigin: `http://127.0.0.1:${peer.port}`,
            slug: 'hq',
        })
    );
    const child = Bun.spawn(['bun', entrypoint, 'start'], {
        env: {
            ...process.env,
            HAUS_COMPUTER_DATA_ROOT: dataRoot,
            HAUS_COMPUTER_RESIDENT: '1',
        },
        stderr: 'pipe',
        stdout: 'pipe',
    });
    spawned.add(child);
    try {
        await rejected.promise;
        await untilFileEvent(
            attachmentRoot,
            async () =>
                (await Bun.file(join(attachmentRoot, 'terminal-unlinked.json')).exists()) &&
                !(await Bun.file(join(attachmentRoot, 'attachment-daemon.pid')).exists())
        );
        const witnessRoot = join(dataRoot, 'servers', witnessId);
        await mkdir(witnessRoot, { recursive: true });
        await writeFile(
            join(witnessRoot, 'attachment.json'),
            JSON.stringify({
                computerId: 'cmp_witness123456789',
                credential: 'witness-credential',
                serverId: witnessId,
                serverOrigin: `http://127.0.0.1:${peer.port}`,
                slug: 'witness',
            })
        );
        await nextSweep.promise;
        expect(validations).toBe(1);
        expect(
            JSON.parse(await readFile(join(attachmentRoot, 'terminal-unlinked.json'), 'utf8'))
        ).toMatchObject({
            computerId: 'cmp_oldoldoldoldold1',
            reason: 'computer_machine_unlinked',
            statusCode: 403,
        });
    } finally {
        child.kill();
        peer.stop(true);
    }
});

test('the Server attachment daemon stays connected until the Server closes it', async () => {
    const dataRoot = await mkdtemp(join(tmpdir(), 'haus-computer-test-'));
    dataRoots.add(dataRoot);
    const connected = Promise.withResolvers<void>();
    let heartbeats = 0;
    const sockets = new Set<ServerWebSocket<undefined>>();
    const peer = Bun.serve({
        hostname: '127.0.0.1',
        fetch(request, server) {
            const pathname = new URL(request.url).pathname;
            if (pathname === '/computer/validate') {
                return Response.json({ valid: true });
            }
            if (pathname === '/computer/attachment' && server.upgrade(request)) {
                return;
            }
            return new Response('missing', { status: 404 });
        },
        port: 0,
        websocket: {
            message(socket, message) {
                sockets.add(socket);
                const frame = JSON.parse(String(message)) as { type?: string };
                if (frame.type === 'bootstrap') {
                    socket.send(JSON.stringify({ mode: 'ordinary', type: 'bootstrap-accepted' }));
                    socket.send(
                        JSON.stringify({
                            intervalMs: 100,
                            timeoutMs: 60_000,
                            type: 'heartbeat-configuration',
                        })
                    );
                }
                if (frame.type === 'heartbeat') {
                    heartbeats += 1;
                    if (heartbeats === 2) {
                        connected.resolve();
                    }
                }
            },
        },
    });
    const serverId = 'srv_test';
    const attachmentRoot = join(dataRoot, 'servers', serverId);
    await mkdir(attachmentRoot, { recursive: true });
    await writeFile(
        join(attachmentRoot, 'attachment.json'),
        JSON.stringify({
            computerId: 'cmp_1234567890123456',
            credential: 'credential',
            serverId,
            serverOrigin: `http://127.0.0.1:${peer.port}`,
            slug: 'hq',
        })
    );
    const child = Bun.spawn(['bun', entrypoint, '__attachment-daemon', serverId], {
        env: { ...process.env, HAUS_COMPUTER_DATA_ROOT: dataRoot },
        stderr: 'pipe',
        stdout: 'pipe',
    });
    spawned.add(child);
    try {
        await Promise.race([
            connected.promise,
            child.exited.then(async (code) => {
                throw new Error(
                    `Computer exited ${code} before connecting: ${await new Response(child.stderr).text()}`
                );
            }),
        ]);
        expect(child.exitCode).toBeNull();
    } finally {
        for (const socket of sockets) {
            socket.close();
        }
        child.kill();
        peer.stop(true);
    }
});

test('a watch-mode attachment daemon reconnects instead of idling in the watcher', async () => {
    const dataRoot = await mkdtemp(join(tmpdir(), 'haus-computer-test-'));
    dataRoots.add(dataRoot);
    const reconnected = Promise.withResolvers<void>();
    const sockets = new Set<ServerWebSocket<undefined>>();
    let connections = 0;
    const peer = Bun.serve({
        hostname: '127.0.0.1',
        fetch(request, server) {
            const pathname = new URL(request.url).pathname;
            if (pathname === '/computer/validate') {
                return Response.json({ valid: true });
            }
            if (pathname === '/computer/attachment' && server.upgrade(request)) {
                return;
            }
            return new Response('missing', { status: 404 });
        },
        port: 0,
        websocket: {
            message(socket, message) {
                sockets.add(socket);
                const frame = JSON.parse(String(message)) as { type?: string };
                if (frame.type !== 'bootstrap') {
                    return;
                }
                connections += 1;
                socket.send(JSON.stringify({ mode: 'ordinary', type: 'bootstrap-accepted' }));
                if (connections === 1) {
                    socket.terminate();
                } else {
                    reconnected.resolve();
                }
            },
        },
    });
    const serverId = 'srv_test';
    const attachmentRoot = join(dataRoot, 'servers', serverId);
    await mkdir(attachmentRoot, { recursive: true });
    await writeFile(
        join(attachmentRoot, 'attachment.json'),
        JSON.stringify({
            computerId: 'cmp_1234567890123456',
            credential: 'credential',
            serverId,
            serverOrigin: `http://127.0.0.1:${peer.port}`,
            slug: 'hq',
        })
    );
    const child = Bun.spawn(['bun', entrypoint, 'start'], {
        env: {
            ...process.env,
            HAUS_COMPUTER_DATA_ROOT: dataRoot,
            HAUS_COMPUTER_RESIDENT: '1',
            HAUS_COMPUTER_USAGE_DISABLED: '1',
            HAUS_COMPUTER_WATCH_ATTACHMENT_DAEMON: '1',
        },
        stderr: 'pipe',
        stdout: 'pipe',
    });
    spawned.add(child);
    try {
        expect(await firstOf(reconnected.promise, child)).toBe('reconnected');
        expect(connections).toBe(2);
    } finally {
        for (const socket of sockets) {
            socket.close();
        }
        child.kill();
        peer.stop(true);
    }
});
