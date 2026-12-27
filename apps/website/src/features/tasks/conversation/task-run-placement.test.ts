import assert from 'node:assert/strict';
import test from 'node:test';
import type { AgentExecutionOutline } from '@haus/api';
import type { TaskRun } from '../../../hooks/tasks/task-runs.ts';
import { placeTaskRuns, readTurnBreaks } from './task-run-placement.ts';

test('a run splits at each agent message: the work before each one sits inside its turn', () => {
    const placement = placeTaskRuns({
        hasOlderHistory: false,
        messages: [
            human('msg_ask', 1),
            agent('msg_plan', 5, 'run_1'),
            agent('msg_done', 30, 'run_1'),
        ],
        runs: [settled('run_1', 2, 31)],
    });
    assert.deepEqual(placement.inTurn.get('msg_plan')?.span, {
        from: null,
        isLast: false,
        to: at(5),
    });
    assert.deepEqual(placement.inTurn.get('msg_done')?.span, {
        from: at(5),
        isLast: false,
        to: at(30),
    });
    assert.deepEqual(
        placement.trailing.map((stretch) => stretch.span),
        [{ from: at(30), isLast: true, to: null }]
    );
});

test('a live run trails with the work after its newest message', () => {
    const placement = placeTaskRuns({
        hasOlderHistory: false,
        messages: [human('msg_ask', 1), agent('msg_plan', 6, 'run_1'), human('msg_steer', 8)],
        runs: [{ runId: 'run_1', status: 'running' }],
    });
    assert.equal(placement.inTurn.get('msg_plan')?.span.to, at(6));
    assert.deepEqual(
        placement.trailing.map((stretch) => [stretch.run.runId, stretch.span.from]),
        [['run_1', at(6)]]
    );
    assert.equal(placement.beforeMessage.size, 0);
    assert.deepEqual(placement.outlineRunIds, []);
});

test('a silent settled run sits before the next message, and trails with nothing after it', () => {
    const placement = placeTaskRuns({
        hasOlderHistory: false,
        messages: [human('msg_ask', 1), human('msg_next', 9)],
        runs: [settled('run_quiet', 2, 3), settled('run_late', 10, 11)],
    });
    assert.deepEqual(
        placement.beforeMessage.get('msg_next')?.map((stretch) => stretch.run.runId),
        ['run_quiet']
    );
    assert.deepEqual(
        placement.trailing.map((stretch) => stretch.run.runId),
        ['run_late']
    );
});

test('retries that stay disconnected between two messages show one notice, the latest', () => {
    const disconnected = (runId: string, from: number, to: number) => ({
        ...settled(runId, from, to),
        failureKind: 'authentication',
        status: 'failed' as const,
    });
    const placement = placeTaskRuns({
        hasOlderHistory: false,
        messages: [human('msg_ask', 1), human('msg_again', 20)],
        runs: [
            disconnected('run_1', 2, 3),
            disconnected('run_2', 4, 5),
            disconnected('run_3', 21, 22),
            settled('run_4', 23, 24),
            disconnected('run_5', 25, 26),
        ],
    });
    assert.deepEqual([...placement.failsAgain], ['run_1', 'run_3']);
    assert.equal(placement.awaitsRepoRunId, null);
});

test('a Task waits for its repo only while its latest run is the one that could not open it', () => {
    const unopened = {
        ...settled('run_1', 2, 3),
        failureKind: 'checkout',
        status: 'failed' as const,
    };
    const waiting = (runs: Parameters<typeof placeTaskRuns>[0]['runs']) =>
        placeTaskRuns({ hasOlderHistory: false, messages: [human('msg_ask', 1)], runs })
            .awaitsRepoRunId;
    assert.equal(waiting([unopened]), 'run_1');
    assert.equal(waiting([unopened, { runId: 'run_2', status: 'running' }]), null);
});

test('work after a finished run breaks a person’s messages only once its outline shows some', () => {
    const placement = placeTaskRuns({
        hasOlderHistory: false,
        messages: [
            human('msg_ask', 1),
            agent('msg_reply', 5, 'run_1'),
            human('msg_more', 20),
            human('msg_quiet', 40),
            human('msg_end', 60),
        ],
        runs: [settled('run_1', 2, 15), settled('run_silent', 41, 42)],
    });
    assert.deepEqual(
        placement.beforeMessage.get('msg_more')?.map((stretch) => stretch.span.from),
        [at(5)]
    );
    assert.deepEqual(readTurnBreaks(placement, new Map()), ['msg_end']);
    const outlines = new Map([['run_1', outline('run_1', 2, [8_000])]]);
    assert.deepEqual(readTurnBreaks(placement, outlines), ['msg_more', 'msg_end']);
    const before = new Map([['run_1', outline('run_1', 2, [1000])]]);
    assert.deepEqual(readTurnBreaks(placement, before), ['msg_end']);
});

test('a settled run’s last work sits after a person’s message it ran past', () => {
    const placement = placeTaskRuns({
        hasOlderHistory: false,
        messages: [
            human('msg_ask', 1),
            agent('msg_reply', 10, 'run_1'),
            human('msg_steer', 11),
            human('msg_later', 20),
        ],
        runs: [settled('run_1', 2, 12)],
    });
    assert.equal(placement.beforeMessage.has('msg_steer'), false);
    assert.deepEqual(
        placement.beforeMessage.get('msg_later')?.map((stretch) => stretch.span.from),
        [at(10)]
    );
});

test('runs older than the loaded history wait for it, and outlines batch the rest', () => {
    const placement = placeTaskRuns({
        hasOlderHistory: true,
        messages: [human('msg_ask', 10), agent('msg_reply', 12, 'run_new')],
        runs: [settled('run_old', 2, 3), settled('run_new', 11, 13)],
    });
    assert.deepEqual(placement.outlineRunIds, ['run_new']);
    assert.ok(
        [...placement.inTurn.values(), ...placement.trailing].every(
            (stretch) => stretch.run.runId === 'run_new'
        )
    );
});

function outline(runId: string, startSecond: number, offsets: number[]) {
    const value: AgentExecutionOutline = {
        durationMs: 13_000,
        runId,
        startedAt: at(startSecond),
        status: 'completed',
        steps: offsets.map((startOffsetMs, index) => ({
            depth: 0,
            id: `s${index}`,
            kind: 'tool',
            label: 'Ran bun test',
            startOffsetMs,
            status: 'completed',
            toolKind: 'shell',
        })),
    };
    return value;
}

function settled(runId: string, startSecond: number, endSecond: number) {
    const run: TaskRun = {
        endedAt: at(endSecond),
        runId,
        startedAt: at(startSecond),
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
