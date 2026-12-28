import { afterEach, describe, expect, test } from 'bun:test';
import { join } from 'node:path';
import { chatGptConnection, chatGptRun as run } from './codex/codex-connections.fixture.ts';
import { type Answer, calls, inTurn, says } from './codex/codex-stand-in.ts';
import { cutSettleMs, drainLimitMs, drainRunner } from './drain-runner.ts';
import { manualClock } from './manual-clock.ts';
import { connectedRunner } from './model-connections/connection-test-host.ts';
import { drainCleanups, runnerToken } from './runner-test-server.ts';
import { readAgentSession } from './turn/session-file.ts';

afterEach(drainCleanups);

const installs = () => calls('call_1', 'shell', { command: ['bun', 'install'] });

describe('replacing a runner', () => {
    test('an idle runner tells the Server it is leaving and closes at once', async () => {
        const { drained, runner } = await drainingRunner([]);

        expect(await runner.server.frame('runner-draining')).toEqual({ type: 'runner-draining' });
        await drained();
    });

    test('a running turn finishes during the drain, and a new run waits for the next runner', async () => {
        const { drained, runner } = await drainingRunner(
            [installs, () => says('msg_1', 'Installed.')],
            async (started) => {
                started.server.start(run);
                await started.server.frame('ack');
                return await started.server.frame('invocation-request');
            }
        );
        await runner.server.frame('runner-draining');

        runner.server.start({ ...run, runId: 'run_2' });
        runner.server.answer({ exitCode: 0, outcome: 'completed', ...firstCall });

        expect(await runner.server.frame('turn')).toMatchObject({
            runId: 'run_1',
            status: 'completed',
        });
        await drained();
        expect(runner.unread('ack')).toEqual([]);
        expect(runner.unread('invocation-cancel')).toEqual([]);
    });

    test('a turn that outlasts the drain is cut, its command cancelled and its session kept', async () => {
        const { clock, drained, runner } = await drainingRunner([installs], async (started) => {
            started.server.start(run);
            return await started.server.frame('invocation-request');
        });
        await runner.server.frame('runner-draining');

        clock.advance(drainLimitMs - 1);
        expect(runner.turns.wereCut).toBe(false);
        clock.advance(1);

        expect(await runner.server.frame('invocation-cancel')).toMatchObject({ runId: 'run_1' });
        runner.server.answer({ outcome: 'cancelled', ...firstCall });
        expect(await runner.server.frame('turn')).toMatchObject({
            failureCode: 'runner-replaced',
            failureKind: 'update',
            outputProduced: true,
            runId: 'run_1',
            status: 'interrupted',
        });
        await drained();
        expect(await readAgentSession(join(runner.dataDir, 'agents', 'agt_1'))).toMatchObject({
            interruptedTurn: true,
            nativeSessionId: expect.any(String),
        });
    });

    test('a turn that will not settle after the cut never holds the runner open', async () => {
        const hangs = Promise.withResolvers<never>();
        const asked = Promise.withResolvers<void>();
        const { clock, drained, runner } = await drainingRunner(
            [
                () => {
                    asked.resolve();
                    return hangs.promise;
                },
            ],
            async (started) => {
                started.server.start(run);
                await asked.promise;
            }
        );
        await runner.server.frame('runner-draining');

        clock.advance(drainLimitMs);
        await clock.nextTimer();
        clock.advance(cutSettleMs);

        await drained();
        expect(runner.turns.wereCut).toBe(true);
    });

    test('a runner that reconnects while draining tells the Server again', async () => {
        const { drained, runner } = await drainingRunner([installs], async (started) => {
            started.server.start(run);
            return await started.server.frame('invocation-request');
        });
        await runner.server.frame('runner-draining');
        expect(runner.server.hellos).toEqual([hello]);

        runner.server.disconnect();
        await runner.server.frame('runner-inventory');
        expect(await runner.server.frame('runner-draining')).toEqual({ type: 'runner-draining' });
        expect(runner.server.hellos).toEqual([hello, { ...hello, draining: true as const }]);

        runner.server.answer({ outcome: 'failed', ...firstCall });
        await drained();
    });
});

const hello = {
    token: runnerToken,
    type: 'runner-hello' as const,
    understands: ['antigravity-login', 'invocation-started', 'turn-cut'],
};
const firstCall = { runId: 'run_1', seq: 0, toolCallId: 'call_1' };

type StartedRunner = Awaited<ReturnType<typeof connectedRunner>>;

async function drainingRunner(
    answers: readonly Answer[],
    busy: (runner: StartedRunner) => Promise<unknown> = () => Promise.resolve()
) {
    const runner = await connectedRunner(inTurn(...answers));
    runner.server.send({
        connections: [chatGptConnection('first')],
        type: 'runner-model-connections',
    });
    await busy(runner);
    const clock = manualClock();
    const draining = drainRunner({
        clock: clock.clock,
        link: runner.link,
        log: () => undefined,
        turns: runner.turns,
    });
    return { clock, drained: () => draining, runner };
}
