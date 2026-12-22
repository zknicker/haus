import { afterAll, beforeAll, expect, test } from 'bun:test';
import { computerUpdatedTopic } from '../src/realtime/topics.ts';
import {
    connectComputer,
    type FrameClient,
    type InvocationHarness,
    invocationRequest,
    manualInvocationClock,
    startInvocationHarness,
} from './agent-invocations.fixture.ts';
import { captureTopic } from './realtime-capture.ts';
import {
    connectRunner,
    frameOfType,
    type RunnerClient,
    testRunnerToken,
} from './runner.fixture.ts';

const timers = manualInvocationClock();
let setup: InvocationHarness;
let runner: RunnerClient;
let computer: FrameClient;

beforeAll(async () => {
    setup = await startInvocationHarness({ clock: timers.clock, slug: 'invocations-queue' });
    runner = connectRunner(setup.harness, testRunnerToken);
    await runner.next(frameOfType('runner-hello-accepted'));
    computer = await connectComputer(setup.harness, setup.computerCredential);
});

afterAll(async () => {
    runner?.close();
    computer?.close();
    await setup?.close();
});

test('a command that waits its turn past its own timeout still runs and answers', async () => {
    const invocationId = await acceptedCommand('queued');

    timers.advance(60_000);
    timers.advance(60_000);
    computer.send({ invocationId, type: 'invoke-started' });
    await runner.next(frameOfType('invocation-started', { toolCallId: 'toolu_queued' }));
    expect(timers.live()).toEqual([35_000]);
    timers.advance(34_000);
    finish(invocationId);

    expect(await answer('queued')).toMatchObject({ invocationId, outcome: 'completed' });
    expect(computer.frames.filter((frame) => frame.type === 'invoke-cancel')).toEqual([]);
});

test('a command never started ends unknown at the queue bound and is dropped', async () => {
    const invocationId = await acceptedCommand('stuck');

    for (let minute = 1; minute < 30; minute += 1) {
        timers.advance(60_000);
    }
    expect(timers.live()).toEqual([60_000]);
    timers.advance(60_000);

    expect(await answer('stuck')).toMatchObject({ invocationId, outcome: 'unknown' });
    expect(await computer.next(frameOfType('invoke-cancel', { invocationId }))).toEqual({
        dropIfNotStarted: true,
        invocationId,
        type: 'invoke-cancel',
    });
});

test('a waiting command whose Computer is gone ends unknown, and the Computer drops it on return', async () => {
    const invocationId = await acceptedCommand('asleep');
    const presence = captureTopic(computerUpdatedTopic);
    computer.close();
    await presence.next((event) => event.computerId === setup.computerId);
    presence.stop();
    timers.advance(60_000);
    expect(await answer('asleep')).toMatchObject({ invocationId, outcome: 'unknown' });

    computer = await connectComputer(setup.harness, setup.computerCredential);

    const dropped = computer.frames.findIndex(
        (frame) => frame.type === 'invoke-cancel' && frame.invocationId === invocationId
    );
    const attached = computer.frames.findIndex((frame) => frame.type === 'bootstrap-accepted');
    expect(dropped).toBeGreaterThanOrEqual(0);
    expect(dropped).toBeLessThan(attached);
});

test('a runner that asks again learns the command already runs', async () => {
    const invocationId = await acceptedCommand('asked');
    computer.send({ invocationId, type: 'invoke-started' });
    await runner.next(frameOfType('invocation-started', { toolCallId: 'toolu_asked' }));

    runner.send(request('asked'));
    await runner.next(
        () => runner.frames.filter((frame) => frame.toolCallId === 'toolu_asked').length === 2
    );
    finish(invocationId);

    expect(await answer('asked')).toMatchObject({ outcome: 'completed' });
    expect(
        runner.frames
            .filter((frame) => frame.toolCallId === 'toolu_asked')
            .map((frame) => frame.type)
    ).toEqual(['invocation-started', 'invocation-started', 'invocation-result']);
});

test('a runner from before started frames keeps one window from the request and hears only answers', async () => {
    runner.close();
    await runner.closed;
    runner = connectRunner(setup.harness, testRunnerToken, {});
    await runner.next(frameOfType('runner-hello-accepted'));

    const answered = await acceptedCommand('older');
    const invoke = computer.frames.find(frameOfType('invoke', { invocationId: answered }));
    expect(Date.parse(String(invoke?.notAfter)) - Date.now()).toBeLessThanOrEqual(35_000);
    computer.send({ invocationId: answered, type: 'invoke-started' });
    finish(answered);
    expect(await answer('older')).toMatchObject({ outcome: 'completed' });

    const waiting = await acceptedCommand('older_waiting');
    expect(timers.live()).toEqual([35_000]);
    timers.advance(20_000);
    computer.send({ invocationId: waiting, type: 'invoke-started' });
    await barrier('older_started');
    timers.advance(15_000);
    expect(await answer('older_waiting')).toMatchObject({ outcome: 'unknown' });
    expect(runner.frames.filter((frame) => frame.type === 'invocation-started')).toEqual([]);
});

async function acceptedCommand(name: string) {
    runner.send(request(name));
    const invoke = await computer.next(frameOfType('invoke', { runId: `run_${name}` }));
    const invocationId = String(invoke.invocationId);
    computer.send({ invocationId, type: 'invoke-accepted' });
    await barrier(name);
    return invocationId;
}

async function barrier(name: string) {
    const invocationId = `inv_barrier_${name}`;
    finish(invocationId);
    await computer.next(frameOfType('invoke-result-ack', { invocationId }));
}

function request(name: string) {
    return {
        ...invocationRequest(setup.agentId, `run_${name}`, `toolu_${name}`),
        timeoutMs: 5000,
    };
}

function answer(name: string) {
    return runner.next(frameOfType('invocation-result', { toolCallId: `toolu_${name}` }));
}

function finish(invocationId: string) {
    computer.send({
        exitCode: 0,
        invocationId,
        outcome: 'completed',
        output: { kind: 'text', text: 'done' },
        truncated: false,
        type: 'invoke-result',
    });
}
