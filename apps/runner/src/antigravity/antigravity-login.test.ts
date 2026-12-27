import { afterEach, describe, expect, test } from 'bun:test';
import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RunnerUpFrame } from '@haus/api';
import { attachRunner, cleanups, drainCleanups, serverStandIn } from '../runner-test-server.ts';
import { antigravityCli, goodCode, googleLink } from './antigravity-cli.fixture.ts';
import { antigravityLoginFolder } from './antigravity-login-folder.ts';
import { type AntigravityLoginOptions, createAntigravityLogins } from './antigravity-login.ts';

afterEach(drainCleanups);

const patient = { checkMs: 60_000, linkMs: 60_000, totalMs: 60_000 };

describe('signing in with Google', () => {
    test('sends the link, takes the code, and keeps the login in a private folder', async () => {
        const server = serverStandIn();
        const { dataDir } = await attachRunner(server, {
            connections: { antigravityLogin: { command: () => antigravityCli() } },
        });
        server.send({ signInId: 'msi_1', type: 'runner-antigravity-login-start' });
        expect(await server.frame('runner-antigravity-login-link')).toEqual({
            link: googleLink,
            signInId: 'msi_1',
            type: 'runner-antigravity-login-link',
        });
        server.send({ code: goodCode, signInId: 'msi_1', type: 'runner-antigravity-login-code' });
        expect(await server.frame('runner-antigravity-login-finished')).toEqual({
            result: { status: 'connected' },
            signInId: 'msi_1',
            type: 'runner-antigravity-login-finished',
        });

        const folder = antigravityLoginFolder(dataDir, 'msi_1');
        expect((await stat(folder.home)).mode & 0o777).toBe(0o700);
        expect(await readFile(folder.token, 'utf8')).toBe('stand-in login');
    });

    test('gives the CLI no way to open a page', async () => {
        const { logins, next, seen } = await loginRunner();
        logins.start(start('msi_1'));
        await next('runner-antigravity-login-link');
        const { env } = await seen('msi_1');
        expect(['open', 'xdg-open'].map((name) => Bun.which(name, { PATH: env.PATH }))).toEqual([
            null,
            null,
        ]);
        expect(env.SSH_CONNECTION).toBeString();
        expect(env.AGY_CLI_FORCE_FILE_TOKEN_STORAGE).toBe('1');
    });

    test('a wrong code fails with a reason and leaves no folder', async () => {
        const { dataDir, logins, next } = await loginRunner();
        logins.start(start('msi_1'));
        await next('runner-antigravity-login-link');
        logins.submit({ code: '4/bad', signInId: 'msi_1', type: 'runner-antigravity-login-code' });
        expect(await next('runner-antigravity-login-finished')).toMatchObject({
            result: {
                detail: 'Google did not accept that code. Try again with a new one.',
                status: 'failed',
            },
        });
        expect(await folders(dataDir)).toEqual([]);
    });

    test('cancelling ends the CLI and leaves no folder', async () => {
        const { dataDir, logins, next, seen } = await loginRunner();
        logins.start(start('msi_1'));
        await next('runner-antigravity-login-link');
        const { pid } = await seen('msi_1');
        await logins.cancel({ signInId: 'msi_1', type: 'runner-sign-in-cancel' });
        expect(await next('runner-antigravity-login-finished')).toMatchObject({
            result: { status: 'cancelled' },
        });
        expect(() => process.kill(pid, 0)).toThrow();
        expect(await folders(dataDir)).toEqual([]);
    });

    test.each([
        ['silent', { ...patient, linkMs: 1 }, "Google's sign-in did not start in time. Try again."],
        ['other-link', patient, "Google's sign-in gave a link Haus does not recognize."],
    ] as const)('a CLI that is %s fails without a link', async (mode, times, detail) => {
        const { frames, logins, next } = await loginRunner({
            command: () => antigravityCli(mode),
            times,
        });
        logins.start(start('msi_1'));
        expect(await next('runner-antigravity-login-finished')).toMatchObject({
            result: { detail, status: 'failed' },
        });
        expect(frames.map((frame) => frame.type)).not.toContain('runner-antigravity-login-link');
    });

    test('a runner without the CLI says so', async () => {
        const { logins, next } = await loginRunner({
            command: () => {
                throw new Error('No CLI here.');
            },
        });
        logins.start(start('msi_1'));
        expect(await next('runner-antigravity-login-finished')).toMatchObject({
            result: { detail: 'No CLI here.', status: 'failed' },
        });
    });
});

describe('cleaning up logins', () => {
    test('keeps a login the Server has not named yet, then deletes it once unnamed', async () => {
        const { dataDir, logins } = await signedIn('msi_1');
        await logins.keepOnly(list());
        expect(await folders(dataDir)).toEqual(['msi_1']);
        await logins.keepOnly(list('msi_1'));
        await logins.cancel({ signInId: 'msi_1', type: 'runner-sign-in-cancel' });
        expect(await folders(dataDir)).toEqual(['msi_1']);
        await logins.keepOnly(list());
        expect(await folders(dataDir)).toEqual([]);
    });

    test('deletes a finished login the Server could not store', async () => {
        const { dataDir, logins } = await signedIn('msi_1');
        await logins.cancel({ signInId: 'msi_1', type: 'runner-sign-in-cancel' });
        expect(await folders(dataDir)).toEqual([]);
    });

    test('a restarted runner keeps every login until the Server lists them', async () => {
        const { dataDir } = await signedIn('msi_1');
        const restarted = createAntigravityLogins({
            dataDir,
            leaveLogin: () => Promise.resolve(),
            link: { send: () => undefined },
            log: () => undefined,
        });
        await restarted.reattached();
        expect(await folders(dataDir)).toEqual(['msi_1']);
        await restarted.keepOnly(list('msi_2'));
        expect(await folders(dataDir)).toEqual([]);
    });

    test('a new Server link stops the sign-ins the Server forgot', async () => {
        const { dataDir, logins, next } = await loginRunner();
        logins.start(start('msi_1'));
        await next('runner-antigravity-login-link');
        await logins.reattached();
        expect(await next('runner-antigravity-login-finished')).toMatchObject({
            result: { status: 'cancelled' },
        });
        expect(await folders(dataDir)).toEqual([]);
    });
});

async function loginRunner(options: AntigravityLoginOptions = {}) {
    const dataDir = await mkdtemp(join(tmpdir(), 'haus-antigravity-login-'));
    const frames: RunnerUpFrame[] = [];
    const waiting = new Map<string, (frame: RunnerUpFrame) => void>();
    const logins = createAntigravityLogins({
        dataDir,
        leaveLogin: () => Promise.resolve(),
        link: {
            send: (frame) => {
                frames.push(frame);
                waiting.get(frame.type)?.(frame);
            },
        },
        log: () => undefined,
        options: { command: () => antigravityCli(), times: patient, ...options },
    });
    cleanups.push(async () => {
        await logins.close();
        await rm(dataDir, { force: true, recursive: true });
    });
    const next = (type: RunnerUpFrame['type']) => {
        const sent = frames.find((frame) => frame.type === type);
        return sent
            ? Promise.resolve(sent)
            : new Promise<RunnerUpFrame>((resolve) => waiting.set(type, resolve));
    };
    const seen = async (signInId: string) => {
        const { home } = antigravityLoginFolder(dataDir, signInId);
        return JSON.parse(await readFile(join(home, 'seen.json'), 'utf8')) as {
            env: Record<string, string>;
            pid: number;
        };
    };
    return { dataDir, frames, logins, next, seen };
}

async function signedIn(signInId: string) {
    const runner = await loginRunner();
    runner.logins.start(start(signInId));
    await runner.next('runner-antigravity-login-link');
    runner.logins.submit({ code: goodCode, signInId, type: 'runner-antigravity-login-code' });
    expect(await runner.next('runner-antigravity-login-finished')).toMatchObject({
        result: { status: 'connected' },
    });
    return runner;
}

function start(signInId: string) {
    return { signInId, type: 'runner-antigravity-login-start' as const };
}

function list(...loginIds: string[]) {
    return { loginIds, type: 'runner-antigravity-logins' as const };
}

function folders(dataDir: string) {
    return readdir(join(dataDir, 'antigravity/logins'));
}
