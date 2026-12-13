import { afterEach, expect, test } from 'bun:test';
import { mkdir, mkdtemp, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dataRoots, releaseSpawned, runCli, spawned } from './index-processes.test-support.ts';

const entrypoint = fileURLToPath(new URL('./index.ts', import.meta.url));

afterEach(releaseSpawned);

test('setup preserves an unlinked attachment when replacement attachment fails', async () => {
    const dataRoot = await mkdtemp(join(tmpdir(), 'haus-computer-test-'));
    dataRoots.add(dataRoot);
    const serverId = 'srv_oldoldoldoldold1';
    const attachmentRoot = join(dataRoot, 'servers', serverId);
    await mkdir(attachmentRoot, { recursive: true });
    const peer = Bun.serve({
        hostname: '127.0.0.1',
        async fetch(request) {
            const url = new URL(request.url);
            if (url.pathname === '/computer/validate') {
                return Response.json(
                    {
                        code: 'computer_machine_unlinked',
                        error: 'Computer credential was rejected.',
                    },
                    { status: 403 }
                );
            }
            if (url.pathname === '/computer/login') {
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
                await request.json();
                return Response.json(
                    {
                        code: 'computer_attachment_insufficient_role',
                        error: 'Only a Server Owner or Admin can attach a Computer.',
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
    try {
        const child = Bun.spawn(['bun', entrypoint, 'setup', '/hq'], {
            env: {
                ...process.env,
                HAUS_COMPUTER_DISABLE_BROWSER_OPEN: '1',
                HAUS_COMPUTER_DATA_ROOT: dataRoot,
                HAUS_SERVER_ORIGIN: `http://127.0.0.1:${peer.port}`,
            },
            stderr: 'pipe',
            stdout: 'pipe',
        });
        spawned.add(child);
        const stdout = new Response(child.stdout).text();
        expect(await child.exited).toBe(1);
        expect(await stdout).toContain('Open the URL above and enter the code if needed.');
        expect(await stdout).not.toContain('press Enter');
        expect(await stat(join(attachmentRoot, 'attachment.json'))).not.toBeNull();
        expect((await readdir(attachmentRoot)).some((file) => file.includes('.unlinked-'))).toBe(
            false
        );
    } finally {
        peer.stop(true);
    }
});

test('setup archives an unlinked attachment before connecting a recreated Server', async () => {
    const dataRoot = await mkdtemp(join(tmpdir(), 'haus-computer-test-'));
    dataRoots.add(dataRoot);
    const oldServerId = 'srv_oldoldoldoldold1';
    const newServerId = 'srv_newnewnewnewnew1';
    const oldRoot = join(dataRoot, 'servers', oldServerId);
    await mkdir(oldRoot, { recursive: true });
    await writeFile(
        join(oldRoot, 'attachment.json'),
        JSON.stringify({
            computerId: 'cmp_oldoldoldoldold1',
            credential: 'old-credential',
            serverId: oldServerId,
            serverOrigin: 'placeholder',
            slug: 'hq',
        })
    );
    const peer = Bun.serve({
        hostname: '127.0.0.1',
        async fetch(request, server) {
            const url = new URL(request.url);
            if (url.pathname === '/computer/validate') {
                const body = (await request.json()) as { serverId?: string };
                return body.serverId === oldServerId
                    ? Response.json(
                          {
                              code: 'computer_machine_unlinked',
                              error: 'Computer credential was rejected.',
                          },
                          { status: 403 }
                      )
                    : Response.json({ id: 'cmp_newnewnewnewnew1' });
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
                    computerId: 'cmp_newnewnewnewnew1',
                    idempotent: false,
                    serverId: newServerId,
                    slug: 'hq',
                });
            }
            if (url.pathname === '/computer/login/complete') {
                return Response.json({ status: 'completed' });
            }
            if (url.pathname === '/computer/attachment' && server.upgrade(request)) {
                return;
            }
            return new Response('missing', { status: 404 });
        },
        port: 0,
        websocket: {
            message(socket, message) {
                const frame = JSON.parse(String(message)) as { type?: string };
                if (frame.type === 'bootstrap') {
                    socket.send(JSON.stringify({ mode: 'ordinary', type: 'bootstrap-accepted' }));
                }
            },
        },
    });
    try {
        await writeFile(
            join(oldRoot, 'attachment.json'),
            JSON.stringify({
                computerId: 'cmp_oldoldoldoldold1',
                credential: 'old-credential',
                serverId: oldServerId,
                serverOrigin: `http://127.0.0.1:${peer.port}`,
                slug: 'hq',
            })
        );
        await runCli({
            ...process.env,
            HAUS_COMPUTER_DISABLE_BROWSER_OPEN: '1',
            HAUS_COMPUTER_DATA_ROOT: dataRoot,
            HAUS_COMPUTER_ONESHOT: '1',
            HAUS_COMPUTER_USAGE_DISABLED: '1',
            HAUS_SERVER_ORIGIN: `http://127.0.0.1:${peer.port}`,
        });

        const oldFiles = await readdir(oldRoot);
        expect(oldFiles).not.toContain('attachment.json');
        expect(
            oldFiles.some((file) =>
                /^attachment\.json\.unlinked-[0-9]+-[a-f0-9]{8}\.bak$/u.test(file)
            )
        ).toBe(true);
        expect(
            JSON.parse(
                await readFile(join(dataRoot, 'servers', newServerId, 'attachment.json'), 'utf8')
            )
        ).toMatchObject({
            computerId: 'cmp_newnewnewnewnew1',
            serverId: newServerId,
            slug: 'hq',
        });
    } finally {
        peer.stop(true);
    }
});
