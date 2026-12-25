import { afterEach, expect, test } from 'bun:test';
import { join } from 'node:path';
import type { TranscriptContext } from '@earendil-works/pi-ai';
import { fauxAssistantMessage, fauxText } from '@earendil-works/pi-ai/providers/faux';
import { xaiProvider } from '@earendil-works/pi-ai/providers/xai';
import { connectedRunner } from '../model-connections/connection-test-host.ts';
import { refused, xaiKey } from '../model-connections/connection-turns.fixture.ts';
import { fauxProviderAs, roles } from '../pi/pi-faux-run.ts';
import { captainSession } from '../runner-drive-routes.ts';
import { drainCleanups } from '../runner-test-server.ts';
import { readAgentSession } from './session-file.ts';

afterEach(drainCleanups);

const run = { modelConnectionId: 'mc_xai', modelId: 'grok-faux' };

test('a first turn that fails keeps its session, so the next turn still holds it', async () => {
    const seen: string[][] = [];
    const faux = fauxProviderAs('xai', xaiProvider().auth, ['grok-faux']);
    faux.core.setResponses([
        refused('The model stopped answering.'),
        (context: TranscriptContext) => {
            seen.push(roles(context));
            return fauxAssistantMessage([fauxText('Back.')]);
        },
    ]);
    const runner = await connectedRunner(faux.provider);
    runner.server.send({ connections: [xaiKey], type: 'runner-model-connections' });

    runner.server.start({ ...run, runId: 'run_1' });
    expect(await runner.server.frame('turn')).toMatchObject({ runId: 'run_1', status: 'failed' });
    runner.server.start({ ...run, runId: 'run_2' });
    expect(await runner.server.frame('turn')).toMatchObject({
        runId: 'run_2',
        status: 'completed',
    });

    expect(seen).toEqual([['system', 'user', 'user']]);
});

test('a first turn’s session is on disk, marked unfinished, while the model still answers', async () => {
    const answer = Promise.withResolvers<void>();
    const faux = fauxProviderAs('xai', xaiProvider().auth, ['grok-faux']);
    faux.core.setResponses([
        async () => {
            await answer.promise;
            return fauxAssistantMessage([fauxText('Done.')]);
        },
    ]);
    const runner = await connectedRunner(faux.provider);
    runner.server.send({ connections: [xaiKey], type: 'runner-model-connections' });
    const stored = () => readAgentSession(join(runner.dataDir, 'agents', 'agt_1'));

    runner.server.start(run);
    expect(await runner.server.frame('agent-activity')).toMatchObject({ category: 'thinking' });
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
    const seen: string[][] = [];
    const faux = fauxProviderAs('xai', xaiProvider().auth, ['grok-faux']);
    const answer = (context: TranscriptContext) => {
        seen.push(roles(context));
        return fauxAssistantMessage([fauxText('Noted.')]);
    };
    faux.core.setResponses([answer, answer]);
    const runner = await connectedRunner(faux.provider, {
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
    runner.server.send({ connections: [xaiKey], type: 'runner-model-connections' });

    runner.server.start({ ...run, runId: 'run_1' });
    await runner.server.frame('turn');
    answers = false;
    runner.server.start({ ...run, runId: 'run_2' });
    expect(await runner.server.frame('turn')).toMatchObject({
        failureKind: 'transport',
        runId: 'run_2',
        status: 'failed',
    });
    answers = true;
    runner.server.start({ ...run, runId: 'run_3' });
    await runner.server.frame('turn');

    expect(seen).toEqual([
        ['system', 'user'],
        ['system', 'user', 'assistant', 'user'],
    ]);
});
