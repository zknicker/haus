import { afterEach, expect, test } from 'bun:test';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ServerWebSocket } from 'bun';
import { dataRoots, firstOf, releaseSpawned, spawned } from './index-processes.test-support.ts';

const entrypoint = fileURLToPath(new URL('./index.ts', import.meta.url));

afterEach(releaseSpawned);

test('resident start reconnects an attachment after the Server closes it', async () => {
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

test('resident start reconnects an attachment when Server heartbeats silently stop', async () => {
    const dataRoot = await mkdtemp(join(tmpdir(), 'haus-computer-test-'));
    dataRoots.add(dataRoot);
    const reconnected = Promise.withResolvers<void>();
    const sockets = new Set<ServerWebSocket<undefined>>();
    let connections = 0;
    let heartbeats = 0;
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
                const frame = JSON.parse(String(message)) as { id?: number; type?: string };
                if (frame.type === 'bootstrap') {
                    connections += 1;
                    socket.send(JSON.stringify({ mode: 'ordinary', type: 'bootstrap-accepted' }));
                    if (connections > 1) {
                        reconnected.resolve();
                    }
                    return;
                }
                if (frame.type === 'heartbeat-negotiate') {
                    if (connections === 1) {
                        socket.send(
                            JSON.stringify({
                                intervalMs: 100,
                                timeoutMs: 300,
                                type: 'heartbeat-configuration',
                            })
                        );
                    }
                    return;
                }
                if (frame.type === 'heartbeat') {
                    heartbeats += 1;
                    if (heartbeats === 1) {
                        socket.send(JSON.stringify({ id: frame.id, type: 'heartbeat-ack' }));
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
    const child = Bun.spawn(['bun', entrypoint, 'start'], {
        env: {
            ...process.env,
            HAUS_COMPUTER_DATA_ROOT: dataRoot,
            HAUS_COMPUTER_RESIDENT: '1',
            HAUS_COMPUTER_USAGE_DISABLED: '1',
        },
        stderr: 'pipe',
        stdout: 'pipe',
    });
    spawned.add(child);
    try {
        expect(await firstOf(reconnected.promise, child)).toBe('reconnected');
        expect(heartbeats).toBeGreaterThan(1);
        expect(connections).toBe(2);
    } finally {
        for (const socket of sockets) {
            socket.close();
        }
        child.kill();
        peer.stop(true);
    }
});
