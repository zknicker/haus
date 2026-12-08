import assert from 'node:assert/strict';
import test from 'node:test';
import type { AgentExecutionOutline } from '@haus/api';
import { buildRunStepsView, readFailureReason } from './run-steps-model.ts';
import { at, journal, tool } from './run-steps.fixture.ts';
import { describeWork, isQuietWork, readCountsLabel, summarizeOutline } from './work-summary.ts';
import { sliceJournal, wholeRun } from './work-window.ts';

test('a finished stretch names what it did, not how many steps', () => {
    const view = buildRunStepsView({
        journal: journal({
            endedAt: at(64),
            tools: [
                tool({ input: { path: 'a.ts' }, toolCallId: 'call-read', toolName: 'read' }),
                tool({
                    endedAt: at(9),
                    input: { command: 'bun test' },
                    startedAt: at(5),
                    toolCallId: 'call-test',
                }),
            ],
        }),
        now: Date.parse(at(90)),
        phase: 'completed',
    });
    assert.deepEqual(view.counts, { command: 1, read: 1 });
    assert.equal(view.workCount, 2);
    assert.equal(view.durationLabel, '1m 4s');
    assert.equal(view.activeKey, null);
    assert.equal(view.failure, null);
    assert.deepEqual(describeWork(view), {
        failed: false,
        note: null,
        noteTone: 'muted',
        text: 'Read 1 file, ran 1 command',
    });
});

test('counts read in a fixed order and fall back to how long it worked', () => {
    assert.equal(
        readCountsLabel({ command: 4, edit: 2, read: 3 }),
        'Read 3 files, edited 2 files, ran 4 commands'
    );
    assert.equal(readCountsLabel({}), null);
    const thinking = buildRunStepsView({
        journal: journal({
            endedAt: at(25),
            reasoning: [{ endedAt: at(20), id: 'r1', startedAt: at(1), text: 'Weighing it.' }],
        }),
        now: 0,
        phase: 'completed',
    });
    assert.equal(thinking.workCount, 1);
    assert.equal(describeWork(thinking).text, 'Worked for 25s');
});

test('a live stretch names the step running now and keeps counting', () => {
    const view = buildRunStepsView({
        journal: journal({
            status: 'running',
            tools: [
                tool({ input: { path: 'a.ts' }, toolCallId: 'call-done', toolName: 'read' }),
                tool({
                    endedAt: undefined,
                    input: { command: 'bun test' },
                    startedAt: at(5),
                    status: 'running',
                    toolCallId: 'call-live',
                }),
            ],
        }),
        now: Date.parse(at(12)),
        phase: 'running',
    });
    assert.equal(view.steps.at(-1)?.status, 'running');
    assert.equal(view.activeKey, view.steps.at(-1)?.key);
    assert.match(view.liveLabel ?? '', /^Running /);
    const line = describeWork(view);
    assert.match(line.text, /^Running .+…$/);
    assert.equal(line.note, 'Read 1 file, ran 1 command');
});

test('a run working before its first record syncs reads as working', () => {
    const view = buildRunStepsView({ journal: null, now: 0, phase: 'running' });
    assert.equal(describeWork(view).text, 'Working');
    assert.equal(view.workCount, 0);
    assert.equal(isQuietWork(view), false);
});

test('a failed run keeps where it failed on the row', () => {
    const view = buildRunStepsView({
        journal: journal({
            endedAt: at(30),
            status: 'failed',
            tools: [
                tool({ toolCallId: 'call-read', toolName: 'read', input: { path: 'a.ts' } }),
                tool({
                    error: 'exit 1',
                    input: { command: 'bun test' },
                    status: 'failed',
                    toolCallId: 'call-test',
                }),
            ],
        }),
        now: Date.parse(at(40)),
        phase: 'failed',
    });
    const failed = view.steps.at(-1);
    assert.equal(failed?.status, 'failed');
    assert.deepEqual(view.failure?.step, { key: failed?.key, label: failed?.label });
    const line = describeWork(view);
    assert.equal(line.failed, true);
    assert.equal(line.text, `Failed at ${failed?.label}`);
    assert.equal(line.note, 'Read 1 file, ran 1 command');
});

test('a failed step in a stretch that went on shows beside the counts', () => {
    const view = buildRunStepsView({
        journal: journal({
            tools: [
                tool({
                    error: 'exit 1',
                    input: { command: 'bun test' },
                    status: 'failed',
                    toolCallId: 'call-test',
                }),
            ],
        }),
        now: 0,
        phase: 'completed',
    });
    const line = describeWork(view);
    assert.equal(line.noteTone, 'danger');
    assert.match(line.note ?? '', / failed$/);
});

test('a run that failed before any step names its reason in plain words', () => {
    const view = buildRunStepsView({
        journal: journal({
            error: {
                message: 'No Claude connection. Connect one in Settings → Models.',
                name: 'SessionFailureError',
            },
            status: 'failed',
        }),
        now: 0,
        phase: 'failed',
        reason: 'Needs sign-in',
    });
    assert.equal(describeWork(view).text, 'Failed · No Claude connection');
    assert.equal(describeWork(view).note, null);
});

test('without a journal error the failure kind gives the reason, else it just says Failed', () => {
    const kind = buildRunStepsView({
        journal: null,
        now: 0,
        phase: 'failed',
        reason: 'Needs sign-in',
    });
    assert.equal(describeWork(kind).text, 'Failed · Needs sign-in');
    assert.equal(
        describeWork(buildRunStepsView({ journal: null, now: 0, phase: 'failed' })).text,
        'Failed'
    );
});

test('an outline stretch counts its own top-level work and skips bookkeeping', () => {
    const value: AgentExecutionOutline = {
        durationMs: 60_000,
        runId: 'run_1',
        startedAt: at(0),
        status: 'completed',
        steps: [
            outlineStep('s1', 0, 'tool', { toolKind: 'file-read' }),
            outlineStep('s2', 2000, 'bookkeeping'),
            outlineStep('s3', 20_000, 'tool', { toolKind: 'shell' }),
            outlineStep('s4', 21_000, 'tool', { toolKind: 'file-edit' }),
            outlineStep('s5', 22_000, 'tool', { depth: 1, parentId: 's6', toolKind: 'shell' }),
            outlineStep('s6', 21_500, 'subagent'),
        ],
    };
    const before = summarizeOutline(value, { from: null, isLast: false, to: at(10) }, 'completed');
    assert.deepEqual(before.counts, { read: 1 });
    assert.equal(before.durationLabel, '10s');
    const after = summarizeOutline(value, { from: at(10), isLast: true, to: null }, 'completed');
    assert.deepEqual(after.counts, { command: 1, edit: 1, subagent: 1 });
    assert.equal(after.durationLabel, '50s');
    const quiet = summarizeOutline(value, { from: at(59), isLast: true, to: null }, 'completed');
    assert.equal(isQuietWork(quiet), true);
});

test('settled outlines with no steps never say 0 steps', () => {
    const outline: AgentExecutionOutline = {
        durationMs: 1,
        runId: 'run_1',
        startedAt: at(0),
        status: 'failed',
        steps: [],
    };
    assert.equal(
        describeWork(summarizeOutline(outline, wholeRun, 'failed', 'No Claude connection')).text,
        'Failed · No Claude connection'
    );
    assert.equal(describeWork(summarizeOutline(outline, wholeRun, 'interrupted')).text, 'Stopped');
    assert.equal(isQuietWork(summarizeOutline(outline, wholeRun, 'completed')), true);
});

test('a sliced journal keeps sub-agent calls with their parent and the outcome on the last stretch', () => {
    const source = journal({
        endedAt: at(40),
        failure: { message: 'Timed out' },
        status: 'failed',
        tools: [
            tool({ startedAt: at(2), toolCallId: 'call-a' }),
            tool({ startedAt: at(8), toolCallId: 'call-task', toolName: 'task' }),
            tool({ parentToolCallId: 'call-task', startedAt: at(12), toolCallId: 'call-child' }),
            tool({ startedAt: at(20), toolCallId: 'call-b' }),
        ],
    });
    const first = sliceJournal(source, { from: null, isLast: false, to: at(10) });
    assert.deepEqual(
        first.tools.map((entry) => entry.toolCallId),
        ['call-a', 'call-task', 'call-child']
    );
    assert.equal(first.status, 'completed');
    assert.equal(first.failure, undefined);
    assert.equal(first.endedAt, at(10));
    const last = sliceJournal(source, { from: at(10), isLast: true, to: null });
    assert.deepEqual(
        last.tools.map((entry) => entry.toolCallId),
        ['call-b']
    );
    assert.equal(last.status, 'failed');
    assert.equal(last.startedAt, at(10));
    assert.deepEqual(last.failure, { message: 'Timed out' });
});

test('a failure reason keeps its first sentence', () => {
    assert.equal(readFailureReason('Timed out. Try again.'), 'Timed out');
    assert.equal(readFailureReason('  '), null);
    assert.equal(readFailureReason(undefined), null);
});

test('folded calls count one each', () => {
    const view = buildRunStepsView({
        journal: journal({
            tools: [
                tool({ input: { command: 'ls' }, toolCallId: 'call-ls' }),
                tool({ input: { command: 'pwd' }, toolCallId: 'call-pwd' }),
            ],
        }),
        now: 0,
        phase: 'completed',
    });
    assert.equal(view.steps.length, 1);
    assert.equal(view.steps[0]?.kind, 'group');
    assert.deepEqual(view.counts, { command: 2 });
});

test('reasoning becomes a thought step titled by the model', () => {
    const view = buildRunStepsView({
        journal: journal({
            reasoning: [
                { endedAt: at(2), id: 'r1', startedAt: at(1), text: '**Plan**\n\nRead first.' },
            ],
        }),
        now: 0,
        phase: 'completed',
    });
    assert.deepEqual(
        view.steps.map((step) => [step.kind, step.label]),
        [['reasoning', 'Plan']]
    );
    assert.equal(view.steps[0]?.kind === 'reasoning' && view.steps[0].body, 'Read first.');
});

function outlineStep(
    id: string,
    startOffsetMs: number,
    kind: 'bookkeeping' | 'subagent' | 'tool',
    extra: Partial<AgentExecutionOutline['steps'][number]> = {}
) {
    const step: AgentExecutionOutline['steps'][number] = {
        depth: 0,
        durationMs: 1000,
        id,
        kind,
        label: id,
        startOffsetMs,
        status: 'completed',
        ...extra,
    };
    return step;
}
