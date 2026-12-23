import { expect, test } from 'bun:test';
import { mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { liveSetupCommandSchema, type LiveScreenSetup } from '@haus/api';
import { relayArguments } from './desktop.ts';
import { createLiveSetup } from './setup.ts';

test('checking never installs and concurrent setup requests share one Mac install', async () => {
    const statuses: LiveScreenSetup[] = [];
    let builds = 0;
    let exists = false;
    const setup = createLiveSetup(
        () => exists,
        async () => {
            builds++;
            exists = true;
            return 'installed';
        }
    );
    const report = async () => {
        statuses.push(setup.status());
    };
    await setup.request('check', report);
    expect(builds).toBe(0);
    await Promise.all([setup.request('install', report), setup.request('install', report)]);
    expect(statuses).toEqual(['available', 'installing', 'installing', 'installed']);
    await setup.request('install', report);
    expect(builds).toBe(1);
    exists = false;
    expect(setup.status()).toBe('available');
});

test('installation can retry and never reports success without an executable', async () => {
    let attempt = 0;
    const setup = createLiveSetup(
        () => attempt === 3,
        async () => {
            attempt++;
            if (attempt === 1) {
                throw new Error('private installer output');
            }
            return 'installed';
        }
    );
    for (const result of ['failed', 'failed', 'installed'] as const) {
        await setup.request('install', async () => {});
        expect(setup.status()).toBe(result);
    }
    expect(
        liveSetupCommandSchema.safeParse({ type: 'live-setup', action: 'install', path: '/tmp' })
            .success
    ).toBe(false);
});

test('the native relay gets its required viewer assets, separate from its private token', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'haus-relay-launch-'));
    try {
        const args = await relayArguments(dir, 'a'.repeat(64), 12345);
        const value = (key: string) => args[args.indexOf(key) + 1] ?? '';
        expect(value('--bind')).toBe('127.0.0.1');
        expect(value('--mic')).toBe('off');
        expect(value('--audio-output')).toBe('off');
        expect((await readdir(value('--viewer-dir'))).sort()).toEqual(['index.html', 'viewer.js']);
        expect((await stat(value('--token-file'))).mode & 0o777).toBe(0o600);
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
});
