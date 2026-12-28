import { afterEach, describe, expect, test } from 'bun:test';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chatGptConnection, chatGptRun as run } from '../codex/codex-connections.fixture.ts';
import {
    type Answer,
    calls,
    conversationOf,
    type OpenAiRequest,
    says,
} from '../codex/codex-stand-in.ts';
import { drainLimitMs, drainRunner } from '../drain-runner.ts';
import { manualClock } from '../manual-clock.ts';
import { connectedRunner } from '../model-connections/connection-test-host.ts';
import { cleanups, drainCleanups } from '../runner-test-server.ts';

afterEach(drainCleanups);

const deploys = () => calls('call_1', 'shell', { command: ['./deploy.sh'] });

describe('continuing a cut turn', () => {
    test('after a crash mid-command, the next runner never sends the command again and the turn picks up in its session', async () => {
        const before = await runner(deploys);
        before.server.start(run);
        await before.server.frame('invocation-request');
        const dataDir = await diskAtCrash(before.dataDir);

        const after = await runner(finishes, dataDir);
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
        expect(after.openAi.requests.map(continued)).toEqual([
            {
                conversation: ['user', 'function_call', 'function_call_output', 'user'],
                text: expect.stringMatching(
                    /may or may not have taken effect:.*- shell .*deploy\.sh.*\[turn cut · Haus restarted\]/su
                ),
            },
        ]);
    });

    test('after an update cuts a command, the next runner resumes past it with one opening', async () => {
        const before = await runner(deploys);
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

        const after = await runner(finishes, before.dataDir);
        after.server.start({ ...run, runId: 'run_2', turnCut: { cause: 'update' } });
        expect(await after.server.frame('turn')).toMatchObject({ status: 'completed' });

        expect(after.unread('invocation-request')).toEqual([]);
        const [prompt] = after.openAi.requests.map(continued);
        expect(prompt?.conversation).toEqual([
            'user',
            'function_call',
            'function_call_output',
            'user',
        ]);
        expect(prompt?.text).toContain('"text":"[turn cut · Haus updated]');
        expect(prompt?.text).not.toContain('was interrupted by Haus');
    });
});

const finishes = () => says('msg_1', 'Deployed.');

function continued(request: OpenAiRequest) {
    return {
        conversation: conversationOf(request),
        text: JSON.stringify(request.input.findLast(({ role }) => role === 'user')?.content),
    };
}

async function runner(answer: Answer, dataDir?: string) {
    const connected = await connectedRunner(answer, dataDir ? { dataDir } : {});
    connected.server.send({
        connections: [chatGptConnection('first')],
        type: 'runner-model-connections',
    });
    return connected;
}

async function diskAtCrash(dataDir: string) {
    const copy = await mkdtemp(join(tmpdir(), 'haus-runner-crashed-'));
    cleanups.push(() => rm(copy, { force: true, recursive: true }));
    await cp(dataDir, copy, { recursive: true });
    return copy;
}
