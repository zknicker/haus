import { expect, test } from 'bun:test';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAttachmentStore } from './attachment-store.ts';
import { normalizeHttpOrigin } from './haus-origin.ts';
import {
    type ComputerLoginSession,
    ensureComputerLoginSession,
    readComputerLoginSession,
} from './login.ts';

test('validates HTTP origins without rewriting custom servers', () => {
    expect(normalizeHttpOrigin('https://haus.chat/path')).toBe('https://haus.chat');
    expect(normalizeHttpOrigin('http://localhost:1234/path')).toBe('http://localhost:1234');
    expect(() => normalizeHttpOrigin('file:///tmp/app')).toThrow('HTTP(S)');
});

test('attachment reads keep the credential, and listings never carry it', async () => {
    const root = await mkdtemp(join(tmpdir(), 'haus-attachment-migration-'));
    const directory = join(root, 'servers', 'srv_test');
    const attachment = {
        computerId: 'cmp_test',
        credential: 'unchanged-attachment-credential',
        serverId: 'srv_test',
        serverOrigin: 'https://haus.chat',
        slug: 'test',
    };
    try {
        await mkdir(directory, { recursive: true });
        await writeFile(join(directory, 'attachment.json'), JSON.stringify(attachment));
        const store = createAttachmentStore(root);
        const { credential: _, ...record } = attachment;
        expect(await store.readAttachment('srv_test')).toEqual(attachment);
        expect(await store.findAttachment('test')).toEqual(record);
        expect(await store.listAttachments()).toEqual([record]);
        expect(await store.readAttachment('../outside')).toBeNull();
        expect(JSON.parse(await readFile(join(directory, 'attachment.json'), 'utf8'))).toEqual(
            attachment
        );
    } finally {
        await rm(root, { force: true, recursive: true });
    }
});

test('login refresh sends credentials directly to its saved Haus origin', async () => {
    const root = await mkdtemp(join(tmpdir(), 'haus-login-migration-'));
    const routes: string[] = [];
    const server = Bun.serve({
        hostname: '127.0.0.1',
        port: 0,
        fetch(request) {
            const url = new URL(request.url);
            routes.push(url.pathname);
            if (url.pathname !== '/computer/login/refresh') {
                return new Response('missing', { status: 404 });
            }
            return Response.json({
                ...stored,
                origin: url.origin,
                accessTokenExpiresAt: new Date(Date.now() + 60_000).toISOString(),
                status: 'refreshed',
            });
        },
    });
    const origin = server.url.origin;
    const stored: ComputerLoginSession = {
        accessToken: `gcl_at_${'a'.repeat(43)}`,
        accessTokenExpiresAt: new Date(Date.now() - 60_000).toISOString(),
        origin,
        refreshToken: `gcl_rt_${'b'.repeat(43)}`,
        refreshTokenExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        sessionId: 'cls_1234567890123456',
    };
    try {
        await writeFile(join(root, 'login.json'), JSON.stringify(stored));
        const session = await readComputerLoginSession(root);
        expect(session?.origin).toBe(origin);
        if (!session) {
            throw new Error('Expected the saved login session.');
        }
        const refreshed = await ensureComputerLoginSession({ dataRoot: root, session });
        expect(refreshed.origin).toBe(origin);
        expect(routes).toEqual(['/computer/login/refresh']);
        expect(JSON.parse(await readFile(join(root, 'login.json'), 'utf8')).origin).toBe(origin);
    } finally {
        server.stop(true);
        await rm(root, { force: true, recursive: true });
    }
});
