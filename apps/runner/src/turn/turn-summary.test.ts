import { expect, test } from 'bun:test';
import { StartingCheckoutError } from './turn-failure.ts';
import { turnFacts, turnSummary } from './turn-summary.ts';

const base = {
    activity: { operations: [] },
    endedAt: '2026-11-19T12:00:05.000Z',
    start: {
        agentId: 'agt_1',
        modelId: 'claude-opus-4-5',
        runId: 'run_1',
        runtimeId: 'claude-agent-sdk',
    },
    startedAt: '2026-11-19T12:00:00.000Z',
    visibleMessages: [],
};

test('a completed turn counts its sends and reports output', () => {
    expect(
        turnSummary({
            ...base,
            dispatched: true,
            result: { failure: null, status: 'completed', tokenUsage: null },
            sendCount: 2,
        })
    ).toEqual({
        activity: { operations: [] },
        agentId: 'agt_1',
        endedAt: '2026-11-19T12:00:05.000Z',
        messageCount: 2,
        modelId: 'claude-opus-4-5',
        outputProduced: true,
        runId: 'run_1',
        runtimeId: 'claude-agent-sdk',
        startedAt: '2026-11-19T12:00:00.000Z',
        status: 'completed',
        summary: 'Sent 2 message(s).',
        tokenUsage: null,
        type: 'turn',
        visibleMessages: [],
    });
});

test('an interrupted turn with no sends and no dispatches produced no output', () => {
    expect(
        turnSummary({
            ...base,
            dispatched: false,
            result: { failure: null, status: 'interrupted', tokenUsage: null },
            sendCount: 0,
        })
    ).toMatchObject({
        messageCount: 0,
        outputProduced: false,
        summary: 'The Agent turn was interrupted.',
    });
});

test('a failed turn that dispatched but sent nothing produced output, so its inbox is not requeued', () => {
    expect(
        turnSummary({
            ...base,
            dispatched: true,
            result: { failure: new Error('model refused'), status: 'failed', tokenUsage: null },
            sendCount: 0,
        })
    ).toMatchObject({
        messageCount: 0,
        outputProduced: true,
        status: 'failed',
        summary: 'The Agent turn did not complete.',
    });
});

test('a turn names a compaction and a memory warning crossing, and a tidy its own summary', () => {
    const turn = (result: Parameters<typeof turnSummary>[0]['result']) =>
        turnSummary({ ...base, dispatched: false, result, sendCount: 0 });
    const completed = { failure: null, status: 'completed' as const, tokenUsage: null };

    expect(turn({ ...completed, ...turnFacts(true, true) })).toMatchObject({
        compacted: true,
        memoryCrossedWarning: true,
        summary: 'Sent 0 message(s).',
    });
    expect(turn({ ...completed, ...turnFacts(false, false) })).not.toHaveProperty('compacted');
    expect(turn({ ...completed, summary: 'Merged two notes.' }).summary).toBe('Merged two notes.');
});

test('a turn whose starting repo did not open produced no output, so Retry has its work again', () => {
    expect(
        turnSummary({
            ...base,
            dispatched: true,
            result: {
                failure: new StartingCheckoutError('ada/tide', 'The branch is gone.'),
                status: 'failed',
                tokenUsage: null,
            },
            sendCount: 0,
        })
    ).toMatchObject({ failureReason: 'The branch is gone.', outputProduced: false });
});
