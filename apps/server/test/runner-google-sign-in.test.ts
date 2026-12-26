import { afterAll, beforeAll, expect, test } from 'bun:test';
import { type HausServerHarness, startHausServerHarness } from './haus-server-harness.ts';
import {
    type ConnectionServer,
    connectionsAnnounced,
    seedConnectionServer,
    snapshotAfter,
} from './model-connection.fixture.ts';
import {
    connectRunner,
    frameOfType,
    type RunnerClient,
    testRunnerToken,
} from './runner.fixture.ts';

const link =
    'https://accounts.google.com/o/oauth2/auth?client_id=c&redirect_uri=https%3A%2F%2Fantigravity.google%2Foauth-callback&response_type=code&state=state-1';
let harness: HausServerHarness;
let seed: ConnectionServer;
let runner: RunnerClient;
let connectionId: string;
let firstLogin: string;

beforeAll(async () => {
    harness = await startHausServerHarness({ runnerToken: testRunnerToken });
    seed = await seedConnectionServer(harness, 'google-sign-in');
});

afterAll(async () => {
    runner?.close();
    seed?.owner.close();
    await harness?.close();
});

test('a runner from before Google sign-in cannot start one', async () => {
    const older = connectRunner(harness, testRunnerToken, { understands: [] });
    await older.next(frameOfType('runner-model-connections'));
    await expect(start()).rejects.toMatchObject({ data: { code: 'SERVICE_UNAVAILABLE' } });
    older.close();
    await older.closed;
});

test('a Google sign-in shows its link, takes the code, and stores only which login it is', async () => {
    runner = connectRunner(harness, testRunnerToken);
    expect((await runner.next(frameOfType('runner-antigravity-logins'))).loginIds).toEqual([]);
    const signInId = await linked();
    expect(await read(signInId)).toMatchObject({ link, provider: 'gemini', state: 'link' });

    await expect(submit(signInId, 'https://example.com/?code=4/a')).rejects.toMatchObject({
        data: { code: 'BAD_REQUEST' },
        message: "That is not Google's code. Copy it again.",
    });
    expect(await read(signInId)).toMatchObject({ state: 'link' });

    expect(await submit(signInId, ' 4/the-code\n')).toMatchObject({ state: 'checking' });
    expect(await runner.next(frameOfType('runner-antigravity-login-code', { signInId }))).toEqual({
        code: '4/the-code',
        signInId,
        type: 'runner-antigravity-login-code',
    });
    const seen = runner.frames.length;
    finish(signInId, { status: 'connected' });
    const snapshot = await runner.next(snapshotAfter(runner, seen));
    expect(snapshot.connections).toMatchObject([
        {
            credential: { kind: 'antigravity-login', loginId: signInId },
            label: 'Gemini plan',
            provider: 'gemini',
        },
    ]);
    const signedIn = await read(signInId);
    connectionId = signedIn.state === 'connected' ? signedIn.connectionId : '';
    firstLogin = signInId;
    expect((await loginsAfter(seen)).loginIds).toEqual([signInId]);
});

test('a wrong code on an existing connection leaves its login alone', async () => {
    const signInId = await linked(connectionId);
    await submit(signInId, '4/wrong');
    const failed = connectionsAnnounced(seed.serverId);
    finish(signInId, { detail: 'Google did not accept that code.', status: 'failed' });
    await failed;
    expect(await read(signInId)).toMatchObject({
        detail: 'Google did not accept that code.',
        state: 'failed',
    });
    expect(await namedLogins()).toEqual([firstLogin]);
});

test('signing in again replaces the login once it succeeded, and a disabled one stays named', async () => {
    const signInId = await linked(connectionId);
    expect(await namedLogins()).toEqual([signInId, firstLogin].toSorted());
    await submit(
        signInId,
        'https://antigravity.google/oauth-callback?state=state-1&code=4/again&scope=email'
    );
    const seen = runner.frames.length;
    finish(signInId, { status: 'connected' });
    expect((await loginsAfter(seen)).loginIds).toEqual([signInId]);
    expect(await read(signInId)).toMatchObject({ connectionId, state: 'connected' });
    firstLogin = signInId;
    expect(await namedLogins()).toEqual([signInId]);
});

test('a login that finished after its sign-in was cancelled is dropped on the runner', async () => {
    const signInId = await linked();
    await seed.owner.trpc.modelConnections.cancelSignIn.mutate({
        serverId: seed.serverId,
        signInId,
    });
    await runner.next(frameOfType('runner-sign-in-cancel', { signInId }));
    const seen = runner.frames.length;
    finish(signInId, { status: 'connected' });
    expect(
        await runner.next(
            (frame) =>
                frameOfType('runner-sign-in-cancel', { signInId })(frame) &&
                runner.frames.indexOf(frame) >= seen
        )
    ).toBeDefined();
    expect(await namedLogins()).toEqual([firstLogin]);
});

test('a runner that goes away ends the sign-in', async () => {
    const signInId = await linked();
    const ended = connectionsAnnounced(seed.serverId);
    runner.close();
    await ended;
    expect(await read(signInId)).toMatchObject({
        detail: 'The runner disconnected. Start the sign-in again.',
        state: 'failed',
    });
    runner = connectRunner(harness, testRunnerToken);
    expect((await runner.next(frameOfType('runner-antigravity-logins'))).loginIds).toEqual([
        firstLogin,
    ]);
});

test('disconnecting stops naming the login', async () => {
    const seen = runner.frames.length;
    await seed.owner.trpc.modelConnections.remove.mutate({ connectionId, serverId: seed.serverId });
    expect((await loginsAfter(seen)).loginIds).toEqual([]);
});

test('no login is listed while one cannot be opened', async () => {
    await harness.sql`insert into model_connections
        (id, server_id, provider, auth_kind, label, position, sealed_credential)
        values ('mcn_broken', ${seed.serverId}, 'gemini', 'antigravity-login', 'Broken', 0, '{}'::jsonb)`;
    const later = connectRunner(harness, testRunnerToken);
    await later.next(frameOfType('runner-model-connections'));
    const { signInId } = await startWith(later);
    await later.next(frameOfType('runner-antigravity-login-start', { signInId }));
    expect(later.frames.filter(frameOfType('runner-antigravity-logins'))).toEqual([]);
    later.close();
});

async function linked(replaceConnectionId?: string) {
    const { signInId } = await start(replaceConnectionId);
    expect(await runner.next(frameOfType('runner-antigravity-login-start', { signInId }))).toEqual({
        signInId,
        type: 'runner-antigravity-login-start',
    });
    const shown = connectionsAnnounced(seed.serverId);
    runner.send({ link, signInId, type: 'runner-antigravity-login-link' });
    await shown;
    return signInId;
}

function start(replaceConnectionId?: string) {
    return seed.owner.trpc.modelConnections.startSignIn.mutate({
        label: 'Gemini plan',
        provider: 'gemini',
        ...(replaceConnectionId ? { replaceConnectionId } : {}),
        serverId: seed.serverId,
    });
}

async function startWith(client: RunnerClient) {
    await client.opened;
    return await start();
}

function read(signInId: string) {
    return seed.owner.trpc.modelConnections.signIn.query({ serverId: seed.serverId, signInId });
}

function submit(signInId: string, code: string) {
    return seed.owner.trpc.modelConnections.submitSignInCode.mutate({
        code,
        serverId: seed.serverId,
        signInId,
    });
}

function finish(signInId: string, result: Record<string, string>) {
    runner.send({ result, signInId, type: 'runner-antigravity-login-finished' });
}

function loginsAfter(seen: number) {
    return runner.next(
        (frame) =>
            frame.type === 'runner-antigravity-logins' && runner.frames.indexOf(frame) >= seen
    );
}

async function namedLogins() {
    const seen = runner.frames.length;
    await seed.owner.trpc.modelConnections.setEnabled.mutate({
        connectionId,
        enabled: false,
        serverId: seed.serverId,
    });
    const { loginIds } = await loginsAfter(seen);
    return (loginIds as string[]).toSorted();
}
