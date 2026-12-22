import assert from 'node:assert/strict';
import test from 'node:test';
import type { AgentExecutionOutline } from '@haus/api';
import { buildRunStepsView } from './run-steps-model.ts';
import { at, journal, tool } from './run-steps.fixture.ts';
import {
    describeWork,
    isQuietWork,
    readCountsLabel,
    readWorkText,
    summarizeOutline,
} from './work-summary.ts';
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
        counts: 'read 1 file, ran 1 command',
        duration: '1m 4s',
        lead: 'Worked for',
    });
});

test('counts read in a fixed order after how long it worked', () => {
    assert.equal(
        readCountsLabel({ command: 4, edit: 2, read: 3 }),
        'read 3 files, edited 2 files, ran 4 commands'
    );
    assert.equal(readCountsLabel({}), null);
    assert.equal(readCountsLabel({}, 400), null);
    assert.equal(
        readWorkText(
            describeWork(
                buildRunStepsView({
                    journal: journal({ endedAt: at(25) }),
                    now: 0,
                    phase: 'completed',
                })
            )
        ),
        'Worked for 25s'
    );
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
    assert.match(line.lead, /^Running .+…$/);
    assert.equal(line.duration, null);
    assert.equal(line.counts, 'read 1 file');
});

test('a run working before its first record syncs reads as working', () => {
    const view = buildRunStepsView({ journal: null, now: 0, phase: 'running' });
    assert.equal(readWorkText(describeWork(view)), 'Working');
    assert.equal(view.workCount, 0);
    assert.equal(isQuietWork(view), false);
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
    const failed = summarizeOutline(outline, wholeRun, 'failed', {
        detail: null,
        reason: 'No Claude connection',
    });
    assert.equal(failed.workCount, 0);
    assert.equal(failed.failure?.reason, 'No Claude connection');
    assert.equal(
        readWorkText(describeWork(summarizeOutline(outline, wholeRun, 'interrupted'))),
        'Stopped'
    );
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
    assert.equal(view.steps[0]?.label, 'Ran 2 commands');
});

test('a live fold names the command running in it, not how many there are', () => {
    const view = buildRunStepsView({
        journal: journal({
            status: 'running',
            tools: [
                tool({ input: { command: 'ls' }, toolCallId: 'call-ls' }),
                tool({
                    endedAt: undefined,
                    input: { command: 'bun run typecheck' },
                    startedAt: at(5),
                    status: 'running',
                    toolCallId: 'call-live',
                }),
            ],
        }),
        now: Date.parse(at(12)),
        phase: 'running',
    });
    assert.equal(view.steps[0]?.kind, 'group');
    assert.match(view.steps[0]?.label ?? '', /^Running .*typecheck/);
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
    kind: 'bookkeeping' | 'reasoning' | 'subagent' | 'tool',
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
