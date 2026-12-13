import assert from 'node:assert/strict';
import test from 'node:test';
import type { AgentTurn } from '@haus/api';
import { mergeTaskRuns } from './task-runs.ts';
import { shouldReadRunJournal } from './use-task-run-steps.ts';

test('settled runs read oldest first and the working run comes last', () => {
    const runs = mergeTaskRuns({
        activeRunId: 'run_3',
        settlingRunId: null,
        turns: [turn('run_2', 'failed'), turn('run_1', 'completed')],
    });
    assert.deepEqual(
        runs.map((run) => [run.runId, run.status]),
        [
            ['run_1', 'completed'],
            ['run_2', 'failed'],
            ['run_3', 'running'],
        ]
    );
});

test('a run that just settled stays running until its turn arrives', () => {
    const before = mergeTaskRuns({
        activeRunId: null,
        settlingRunId: 'run_2',
        turns: [turn('run_1', 'completed')],
    });
    assert.deepEqual(
        before.map((run) => [run.runId, run.status]),
        [
            ['run_1', 'completed'],
            ['run_2', 'running'],
        ]
    );
    const after = mergeTaskRuns({
        activeRunId: null,
        settlingRunId: 'run_2',
        turns: [turn('run_2', 'interrupted'), turn('run_1', 'completed')],
    });
    assert.deepEqual(
        after.map((run) => [run.runId, run.status]),
        [
            ['run_1', 'completed'],
            ['run_2', 'interrupted'],
        ]
    );
});

test('an active run already settled is not listed twice', () => {
    const runs = mergeTaskRuns({
        activeRunId: 'run_1',
        settlingRunId: 'run_1',
        turns: [],
    });
    assert.deepEqual(runs, [{ runId: 'run_1', status: 'running' }]);
});

test('a run reads its journal while it runs or once someone opens it', () => {
    const settledRun = { ...turn('run_1', 'completed'), status: 'completed' as const };
    assert.equal(shouldReadRunJournal({ opened: false, run: settledRun }), false);
    assert.equal(shouldReadRunJournal({ opened: true, run: settledRun }), true);
    assert.equal(
        shouldReadRunJournal({ opened: false, run: { runId: 'run_2', status: 'running' } }),
        true
    );
});

function turn(runId: string, status: AgentTurn['status']) {
    const settled: AgentTurn = {
        activity: { operations: [] },
        agentId: 'agt_task',
        endedAt: '2026-12-01T10:01:00.000Z',
        failureKind: null,
        messageCount: 1,
        outputProduced: true,
        runId,
        startedAt: '2026-12-01T10:00:00.000Z',
        status,
        summary: null,
        totalTokens: null,
        trigger: null,
    };
    return settled;
}
