import { afterEach, expect, jest, test } from 'bun:test';
import { chatGptConnection, chatGptRun } from '../codex/codex-connections.fixture.ts';
import { calls, inTurn, says } from '../codex/codex-stand-in.ts';
import { connectedRunner } from '../model-connections/connection-test-host.ts';
import { drainCleanups } from '../runner-test-server.ts';

afterEach(() => {
    jest.useRealTimers();
    return drainCleanups();
});

const hourMs = 60 * 60_000;

test('a turn that goes quiet for an hour mid-work still completes, as a Claude Code session would', async () => {
    const asked = Promise.withResolvers<void>();
    const answer = Promise.withResolvers<void>();
    const runner = await connectedRunner(
        inTurn(
            () => calls('call_1', 'shell', { command: ['haus', 'nope'] }),
            async () => {
                asked.resolve();
                await answer.promise;
                return says('msg_1', 'Done.');
            }
        )
    );
    runner.server.send({
        connections: [chatGptConnection('first')],
        type: 'runner-model-connections',
    });
    jest.useFakeTimers();

    runner.server.start({ ...chatGptRun, runId: 'run_1' });
    await asked.promise;
    jest.advanceTimersByTime(hourMs);
    answer.resolve();

    const turn = (await runner.server.frame('turn')) as { endedAt: string; startedAt: string };
    expect(turn).toMatchObject({ runId: 'run_1', status: 'completed' });
    expect(Date.parse(turn.endedAt) - Date.parse(turn.startedAt)).toBeGreaterThanOrEqual(hourMs);
});
