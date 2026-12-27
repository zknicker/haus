import { afterEach, expect, test } from 'bun:test';
import { mkdir, mkdtemp, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { ModelConnectionCredential, RunnerModelConnection } from '@haus/api';
import { cleanups, drainCleanups } from '../runner-test-server.ts';
import { antigravityAccount } from './antigravity-account.ts';
import { antigravityCli } from './antigravity-cli.fixture.ts';
import { antigravityToken, createLoginFolder, deleteLogin } from './antigravity-login-folder.ts';
import { AntigravitySignedOutError, readAntigravityUsage } from './antigravity-usage.ts';

afterEach(drainCleanups);

const signedOut = {
    category: 'access',
    message: 'Google signed Zach plan out. Sign in again in Settings → Models.',
};

test('a profile reads the login through a link, and a refreshed copy is linked again', async () => {
    const { dataDir, profile } = await folders();
    const token = await login(dataDir, 'msi_1');
    const input = { connection: connection(google('msi_1')), dataDir, profile };
    const { env } = await antigravityAccount(input);
    expect(env).toMatchObject({ AGY_CLI_FORCE_FILE_TOKEN_STORAGE: '1' });
    expect(env).not.toHaveProperty('GEMINI_API_KEY');
    expect(await realpath(antigravityToken(profile))).toBe(await realpath(token));

    await refresh(profile);
    await antigravityAccount(input);
    expect(await realpath(antigravityToken(profile))).toBe(await realpath(token));
    expect(await readFile(token, 'utf8')).toBe('login msi_1');
});

test('an API key leaves no login behind and keeps the other CLI settings', async () => {
    const { dataDir, profile } = await folders();
    await login(dataDir, 'msi_1');
    await antigravityAccount({ connection: connection(google('msi_1')), dataDir, profile });
    const settings = join(profile, 'antigravity-cli/settings.json');
    await writeFile(settings, JSON.stringify({ theme: 'dark' }));

    const { env } = await antigravityAccount({
        connection: connection({ key: 'gemini-test-key', kind: 'api-key' }),
        dataDir,
        profile,
    });
    expect(env.GEMINI_API_KEY).toBe('gemini-test-key');
    expect(await Bun.file(antigravityToken(profile)).exists()).toBe(false);
    expect(await Bun.file(settings).json()).toEqual({
        auth: { type: 'gemini-api-key' },
        theme: 'dark',
    });
});

test('a login the runner does not hold asks the person to sign in again', async () => {
    const { dataDir, profile } = await folders();
    for (const loginId of ['msi_gone', 'this-mac']) {
        await expect(
            antigravityAccount({ connection: connection(google(loginId)), dataDir, profile })
        ).rejects.toMatchObject(signedOut);
    }
});

test("deleting a login deletes its refreshed copies, and no other login's", async () => {
    const { dataDir, profile } = await folders();
    const moved = join(dataDir, 'moved');
    await mkdir(moved);
    await login(dataDir, 'msi_1');
    await login(dataDir, 'msi_2');
    const first = connection(google('msi_1'));
    await antigravityAccount({ connection: first, dataDir, profile });
    await antigravityAccount({ connection: first, dataDir, profile: moved });
    await antigravityAccount({ connection: connection(google('msi_2')), dataDir, profile: moved });
    await refresh(profile);
    await refresh(moved);

    await deleteLogin(dataDir, 'msi_1');
    expect(await Bun.file(antigravityToken(profile)).exists()).toBe(false);
    expect(await readFile(antigravityToken(moved), 'utf8')).toBe('refreshed');
});

test("plan usage shows Gemini's two windows, and a signed-out plan says so", async () => {
    const { dataDir } = await folders();
    await createLoginFolder(dataDir, 'msi_1');
    expect(
        await readAntigravityUsage({ command: antigravityCli(), dataDir, loginId: 'msi_1' })
    ).toEqual([
        { id: 'current-session', label: '5-hour', resetsAt: null, usedPercent: 0 },
        {
            id: 'current-week',
            label: 'Weekly',
            resetsAt: '2026-12-28T16:42:11.000Z',
            usedPercent: 13,
        },
    ]);
    await expect(
        readAntigravityUsage({ command: antigravityCli('signed-out'), dataDir, loginId: 'msi_1' })
    ).rejects.toBeInstanceOf(AntigravitySignedOutError);
});

test('a login deleted while its plan was read does not come back', async () => {
    const { dataDir } = await folders();
    const token = await login(dataDir, 'msi_1');
    await deleteLogin(dataDir, 'msi_1');
    await mkdir(dirname(token), { recursive: true });
    await writeFile(token, 'refreshed');

    await readAntigravityUsage({ command: antigravityCli(), dataDir, loginId: 'msi_1' });
    expect(await Bun.file(token).exists()).toBe(false);
});

async function folders() {
    const dataDir = await mkdtemp(join(tmpdir(), 'haus-antigravity-account-'));
    cleanups.push(() => rm(dataDir, { force: true, recursive: true }));
    const profile = join(dataDir, 'profile');
    await mkdir(profile);
    return { dataDir, profile };
}

async function login(dataDir: string, loginId: string) {
    const { geminiDir, token } = await createLoginFolder(dataDir, loginId);
    await mkdir(join(geminiDir, 'antigravity-cli'));
    await writeFile(token, `login ${loginId}`);
    return token;
}

async function refresh(profile: string) {
    const token = antigravityToken(profile);
    await writeFile(`${token}.tmp`, 'refreshed');
    await rename(`${token}.tmp`, token);
}

function google(loginId: string) {
    return { kind: 'antigravity-login' as const, loginId };
}

function connection(credential: ModelConnectionCredential) {
    const made: RunnerModelConnection = {
        credential,
        credentialVersion: 1,
        id: 'mcn_1',
        label: 'Zach plan',
        provider: 'gemini',
        serverId: 'srv_1',
        webSearch: true,
    };
    return made;
}
