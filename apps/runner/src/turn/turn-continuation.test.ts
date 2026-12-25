import { afterEach, describe, expect, test } from 'bun:test';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TranscriptContext } from '@earendil-works/pi-ai';
import {
    type FauxResponseStep,
    fauxAssistantMessage,
    fauxText,
    fauxToolCall,
} from '@earendil-works/pi-ai/providers/faux';
import { xaiProvider } from '@earendil-works/pi-ai/providers/xai';
import { drainLimitMs, drainRunner } from '../drain-runner.ts';
import { manualClock } from '../manual-clock.ts';
import { connectedRunner } from '../model-connections/connection-test-host.ts';
import { xaiKey } from '../model-connections/connection-turns.fixture.ts';
import { fauxProviderAs, roles } from '../pi/pi-faux-run.ts';
import { cleanups, drainCleanups } from '../runner-test-server.ts';

afterEach(drainCleanups);

const run = { modelConnectionId: 'mc_xai', modelId: 'grok-faux' };
const deploys = fauxAssistantMessage(
    [fauxToolCall('bash', { command: './deploy.sh' }, { id: 'call_1' })],
    { stopReason: 'toolUse' }
);

describe('continuing a cut turn', () => {
    test('after a crash mid-command, the next runner never sends the command again and the turn picks up in its session', async () => {
        const before = await runner([deploys]);
        before.server.start(run);
        await before.server.frame('invocation-request');
        const dataDir = await diskAtCrash(before.dataDir);

        const { prompts, step } = continued();
        const after = await runner([step], dataDir);
        after.server.start(run);
        expect(await after.server.frame('turn')).toMatchObject({
            failureCode: 'runner-crashed',
            failureKind: 'restart',
            outputProduced: true,
            runId: 'run_1',
            status: 'failed',
        });
        after.server.start({ ...run, runId: 'run_2', turnCut: { cause: 'restart' } });
        expect(await after.server.frame('turn')).toMatchObject({
            runId: 'run_2',
            status: 'completed',
        });

        expect(after.unread('invocation-request')).toEqual([]);
        expect(prompts).toEqual([
            {
                roles: ['system', 'user', 'assistant', 'toolResult', 'user'],
                text: expect.stringMatching(
                    /may or may not have taken effect:.*- bash .*deploy\.sh.*\[turn cut · Haus restarted\]/su
                ),
            },
        ]);
    });

    test('after an update cuts a command, the next runner resumes past it with one opening', async () => {
        const before = await runner([deploys]);
        before.server.start(run);
        await before.server.frame('invocation-request');
        const time = manualClock();
        const drained = drainRunner({
            clock: time.clock,
            link: before.link,
            log: () => undefined,
            turns: before.turns,
        });
        time.advance(drainLimitMs);
        await before.server.frame('invocation-cancel');
        before.server.answer({
            outcome: 'cancelled',
            runId: 'run_1',
            seq: 0,
            toolCallId: 'call_1',
        });
        await drained;
        await before.close();

        const { prompts, step } = continued();
        const after = await runner([step], before.dataDir);
        after.server.start({ ...run, runId: 'run_2', turnCut: { cause: 'update' } });
        expect(await after.server.frame('turn')).toMatchObject({ status: 'completed' });

        expect(after.unread('invocation-request')).toEqual([]);
        expect(prompts[0]?.roles).toEqual(['system', 'user', 'assistant', 'toolResult', 'user']);
        expect(prompts[0]?.text).toStartWith('"[turn cut · Haus updated]');
        expect(prompts[0]?.text).not.toContain('was interrupted by Haus');
    });
});

function continued() {
    const prompts: { roles: string[]; text: string }[] = [];
    const step: FauxResponseStep = (context: TranscriptContext) => {
        prompts.push({
            roles: roles(context),
            text: JSON.stringify(context.messages.at(-1)?.content),
        });
        return fauxAssistantMessage([fauxText('Deployed.')]);
    };
    return { prompts, step };
}

async function runner(responses: FauxResponseStep[], dataDir?: string) {
    const faux = fauxProviderAs('xai', xaiProvider().auth, ['grok-faux']);
    faux.core.setResponses(responses);
    const connected = await connectedRunner(faux.provider, dataDir ? { dataDir } : {});
    connected.server.send({ connections: [xaiKey], type: 'runner-model-connections' });
    return connected;
}

async function diskAtCrash(dataDir: string) {
    const copy = await mkdtemp(join(tmpdir(), 'haus-runner-crashed-'));
    cleanups.push(() => rm(copy, { force: true, recursive: true }));
    await cp(dataDir, copy, { recursive: true });
    return copy;
}
