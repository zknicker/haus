import assert from 'node:assert/strict';
import test from 'node:test';
import type { TaskRun } from '../../../hooks/tasks/task-runs.ts';
import { placeTaskRuns } from './task-run-placement.ts';

test('a run with an agent message anchors to it, running or settled', () => {
    const placement = placeTaskRuns({
        hasOlderHistory: false,
        messages: [
            human('msg_ask', 1),
            agent('msg_reply', 3, 'run_1'),
            agent('msg_live', 6, 'run_2'),
        ],
        runs: [settled('run_1', 2), { runId: 'run_2', status: 'running' }],
    });
    assert.deepEqual([...placement.anchoredRunIds], ['run_1', 'run_2']);
    assert.equal(placement.trailing.length, 0);
    assert.equal(placement.beforeMessage.size, 0);
});

test('a running run with no message yet trails the transcript', () => {
    const placement = placeTaskRuns({
        hasOlderHistory: false,
        messages: [human('msg_ask', 1)],
        runs: [{ runId: 'run_1', status: 'running' }],
    });
    assert.deepEqual(
        placement.trailing.map((run) => run.runId),
        ['run_1']
    );
    assert.deepEqual(placement.outlineRunIds, []);
});

test('a silent settled run sits after the message that woke it', () => {
    const placement = placeTaskRuns({
        hasOlderHistory: false,
        messages: [human('msg_ask', 1), human('msg_next', 9)],
        runs: [settled('run_quiet', 2)],
    });
    assert.deepEqual(
        placement.beforeMessage.get('msg_next')?.map((run) => run.runId),
        ['run_quiet']
    );
});

test('a silent run with nothing after it trails', () => {
    const placement = placeTaskRuns({
        hasOlderHistory: false,
        messages: [human('msg_ask', 1)],
        runs: [settled('run_quiet', 2)],
    });
    assert.deepEqual(
        placement.trailing.map((run) => run.runId),
        ['run_quiet']
    );
});

test('runs older than the loaded history wait for it, and outlines batch the rest', () => {
    const placement = placeTaskRuns({
        hasOlderHistory: true,
        messages: [human('msg_ask', 10), agent('msg_reply', 12, 'run_new')],
        runs: [settled('run_old', 2), settled('run_new', 11)],
    });
    assert.deepEqual(placement.outlineRunIds, ['run_new']);
    assert.equal(placement.runsById.has('run_old'), false);
});

function settled(runId: string, second: number) {
    const run: TaskRun = {
        endedAt: at(second + 1),
        runId,
        startedAt: at(second),
        status: 'completed',
    };
    return run;
}

function human(id: string, second: number) {
    return { author: { kind: 'human' as const }, createdAt: at(second), id, runId: null };
}

function agent(id: string, second: number, runId: string) {
    return { author: { kind: 'agent' as const }, createdAt: at(second), id, runId };
}

function at(second: number) {
    return new Date(Date.UTC(2026, 11, 1, 10, 0, second)).toISOString();
}
