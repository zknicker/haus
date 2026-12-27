import { afterEach, expect, test } from 'bun:test';
import { mkdir, readdir, rename, symlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { RunnerModelConnection } from '@haus/api';
import { drainCleanups, live } from '../runner-test-server.ts';
import { classifyFailure } from '../turn/turn-failure.ts';
import { antigravityAccount } from './antigravity-account.ts';
import {
    antigravityLoginFolder,
    antigravityToken,
    createLoginFolder,
    markProfile,
} from './antigravity-login-folder.ts';
import { createAntigravityLogins } from './antigravity-login.ts';
import type { AntigravityAccount } from './antigravity-process.ts';
import {
    antigravityRig,
    apiKey,
    ask,
    calls,
    eventsOf,
    inTurn,
    ran,
    says,
} from './antigravity-stand-in.ts';

afterEach(drainCleanups);

const google: RunnerModelConnection = {
    ...apiKey,
    credential: { kind: 'antigravity-login', loginId: 'msi_1' },
};
const named = (...loginIds: string[]) => ({ loginIds, type: 'runner-antigravity-logins' as const });

test('disconnecting closes idle processes, fails running turns as signed out and leaves no copy', async () => {
    const { finish, keepOnly, refreshed, rig, running } = await signedIn({ isConnected: false });
    const idle = await rig.open(undefined, { agentId: 'agt_2', connection: google });
    await ask(idle, 'Hello.');
    await idle.detach();
    const busy = await rig.open(undefined, { connection: google });
    const turn = await busy.startTurn({ prompt: 'Sleep.', signal: live() });
    const events = eventsOf(turn.events);
    await running;
    const copies = await Promise.all([refreshed('agt_1'), refreshed('agt_2')]);

    await keepOnly(named());
    const last = (await events).at(-1);
    expect(last?.type === 'error' && classifyFailure(last.error)).toEqual({
        failureCode: 'authentication-required',
        failureKind: 'authentication',
    });
    expect(rig.harness.inUse).toBe(0);
    expect(await Promise.all(copies.map((copy) => Bun.file(copy).exists()))).toEqual([
        false,
        false,
    ]);
    expect(await readdir(join(rig.dir, 'antigravity/logins'))).toEqual([]);
    finish();
});

test('signing in again lets a running turn finish on the old login, then deletes it', async () => {
    const { finish, keepOnly, refreshed, rig, running } = await signedIn({ isConnected: true });
    const idle = await rig.open(undefined, { agentId: 'agt_2', connection: google });
    await ask(idle, 'Hello.');
    await idle.detach();
    const busy = await rig.open(undefined, { connection: google });
    const turn = await busy.startTurn({ prompt: 'Sleep.', signal: live() });
    const events = eventsOf(turn.events);
    await running;
    const copy = await refreshed('agt_1');

    const cleaned = keepOnly(named('msi_2'));
    finish();
    expect((await events).at(-1)?.type).toBe('turn-finish');
    expect(await readdir(join(rig.dir, 'antigravity/logins'))).toEqual(['msi_1']);
    await busy.detach();
    await cleaned;
    expect(rig.harness.inUse).toBe(0);
    expect(await Bun.file(copy).exists()).toBe(false);
    expect(await readdir(join(rig.dir, 'antigravity/logins'))).toEqual([]);
});

async function signedIn({ isConnected }: { isConnected: boolean }) {
    const running = Promise.withResolvers<void>();
    const sleeping = Promise.withResolvers<void>();
    const rig = await antigravityRig({
        account: accountWithLogin,
        answer: inTurn(
            () => says('Hello.'),
            () => calls('bash', { command: 'sleep' }),
            () => says('Slept.')
        ),
        isConnected: () => isConnected,
        tools: {
            async bash() {
                running.resolve();
                await sleeping.promise;
                return ran('slept');
            },
        },
    });
    const { token } = await createLoginFolder(rig.dir, 'msi_1');
    await mkdir(dirname(token), { recursive: true });
    await writeFile(token, 'login');
    const logins = createAntigravityLogins({
        dataDir: rig.dir,
        leaveLogin: (loginId) => rig.loginUse.leave(loginId),
        link: { send: () => undefined },
        log: (line) => rig.logs.push(line),
    });
    const refreshed = async (agentId: string) => {
        const copy = antigravityToken(join(rig.dir, agentId, 'antigravity/profile'));
        await writeFile(`${copy}.tmp`, 'refreshed');
        await rename(`${copy}.tmp`, copy);
        return copy;
    };
    return {
        finish: () => sleeping.resolve(),
        keepOnly: logins.keepOnly,
        refreshed,
        rig,
        running: running.promise,
    };
}

function accountWithLogin(dataDir: string) {
    const account: AntigravityAccount = async (_launch, profile) => {
        const { env } = await antigravityAccount({ connection: apiKey, dataDir, profile });
        await markProfile(dataDir, 'msi_1', profile);
        await symlink(antigravityLoginFolder(dataDir, 'msi_1').token, antigravityToken(profile));
        return { env };
    };
    return account;
}
