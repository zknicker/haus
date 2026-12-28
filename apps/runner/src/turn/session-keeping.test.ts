import { afterEach, expect, test } from 'bun:test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chatGptConnection, chatGptRun } from '../codex/codex-connections.fixture.ts';
import { conversationOf, failsWith, inTurn, says } from '../codex/codex-stand-in.ts';
import { connectedRunner } from '../model-connections/connection-test-host.ts';
import { captainSession } from '../runner-drive-routes.ts';
import { cleanups, drainCleanups } from '../runner-test-server.ts';
import { freshSession, readAgentSession } from './session-file.ts';

afterEach(drainCleanups);

const signedIn = {
    connections: [chatGptConnection('first')],
    type: 'runner-model-connections',
};

test('a first turn that fails keeps its session, so the next turn still holds it', async () => {
    const runner = await connectedRunner(
        inTurn(failsWith('insufficient_quota'), () => says('msg_1', 'Back.'))
    );
    runner.server.send(signedIn);

    runner.server.start({ ...chatGptRun, runId: 'run_1' });
    expect(await runner.server.frame('turn')).toMatchObject({ runId: 'run_1', status: 'failed' });
    runner.server.start({ ...chatGptRun, runId: 'run_2' });
    expect(await runner.server.frame('turn')).toMatchObject({
        runId: 'run_2',
        status: 'completed',
    });

    expect(runner.openAi.requests.map(conversationOf)).toEqual([['user'], ['user', 'user']]);
});

test('a first turn’s session is on disk, marked unfinished, while the model still answers', async () => {
    const asked = Promise.withResolvers<void>();
    const answer = Promise.withResolvers<void>();
    const runner = await connectedRunner(async () => {
        asked.resolve();
        await answer.promise;
        return says('msg_1', 'Done.');
    });
    runner.server.send(signedIn);
    const stored = () => readAgentSession(join(runner.dataDir, 'agents', 'agt_1'));

    runner.server.start(chatGptRun);
    expect(await runner.server.frame('agent-activity')).toMatchObject({ category: 'thinking' });
    await asked.promise;
    const during = await stored();
    answer.resolve();
    await runner.server.frame('turn');

    expect(during).toMatchObject({ interruptedTurn: true, nativeSessionId: expect.any(String) });
    expect(await stored()).toMatchObject({
        interruptedTurn: false,
        nativeSessionId: during?.nativeSessionId,
    });
});

test('a turn whose profile the Server could not serve fails to be tried again, and the session stays', async () => {
    let answers = true;
    const runner = await connectedRunner(() => says('msg_1', 'Noted.'), {
        usageRoutes: {
            '/api/agent/profile': () =>
                answers
                    ? Response.json({
                          profile: { handle: 'agt' },
                          session: captainSession('agt', null),
                      })
                    : new Response(null, { status: 503 }),
        },
    });
    runner.server.send(signedIn);

    runner.server.start({ ...chatGptRun, runId: 'run_1' });
    await runner.server.frame('turn');
    answers = false;
    runner.server.start({ ...chatGptRun, runId: 'run_2' });
    expect(await runner.server.frame('turn')).toMatchObject({
        failureKind: 'transport',
        runId: 'run_2',
        status: 'failed',
    });
    answers = true;
    runner.server.start({ ...chatGptRun, runId: 'run_3' });
    await runner.server.frame('turn');

    expect(runner.openAi.requests.map(conversationOf)).toEqual([
        ['user'],
        ['user', 'assistant', 'user'],
    ]);
});

test('a session.json naming an engine the runner no longer has starts a fresh session', async () => {
    const dataDir = await mkdtemp(join(tmpdir(), 'haus-runner-old-session-'));
    cleanups.push(() => rm(dataDir, { force: true, recursive: true }));
    const agentDir = join(dataDir, 'agents', 'agt_1');
    await mkdir(agentDir, { recursive: true });
    await writeFile(
        join(agentDir, 'session.json'),
        JSON.stringify({
            ...freshSession({
                generation: 1,
                harness: 'codex-app-server',
                modelId: chatGptRun.modelId,
            }),
            harness: 'pi-durable',
            interruptedTurn: true,
            nativeSessionId: 'session-of-pi',
        })
    );
    expect(await readAgentSession(agentDir)).toBeNull();
    const runner = await connectedRunner(() => says('msg_1', 'Hello.'), { dataDir });
    runner.server.send(signedIn);

    runner.server.start(chatGptRun);
    expect(await runner.server.frame('turn')).toMatchObject({ status: 'completed' });

    expect(runner.openAi.requests.map(conversationOf)).toEqual([['user']]);
    expect(JSON.stringify(runner.openAi.requests[0]?.input)).not.toContain('interrupted turn');
    expect(await readAgentSession(agentDir)).toMatchObject({
        harness: 'codex-app-server',
        interruptedTurn: false,
        nativeSessionId: expect.not.stringContaining('pi'),
    });
});
