import assert from 'node:assert/strict';
import test from 'node:test';
import { buildOutlineHeader, buildRunStepsView, readFailureReason } from './run-steps-model.ts';
import { at, journal, tool } from './run-steps.fixture.ts';

test('a finished run folds to its step count and duration', () => {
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
    assert.equal(view.summary, '2 steps');
    assert.equal(view.durationLabel, '1m 4s');
    assert.equal(view.activeKey, null);
    assert.equal(view.failure, null);
    assert.deepEqual(
        view.steps.map((step) => [step.kind, step.status]),
        [
            ['tool', 'done'],
            ['tool', 'done'],
        ]
    );
});

test('a running run names its newest running step active and ticks from now', () => {
    const view = buildRunStepsView({
        journal: journal({
            status: 'running',
            tools: [
                tool({ input: { path: 'a.ts' }, toolCallId: 'call-done', toolName: 'read' }),
                tool({
                    endedAt: undefined,
                    input: { command: 'sleep 20' },
                    startedAt: at(5),
                    status: 'running',
                    toolCallId: 'call-live',
                }),
            ],
        }),
        now: Date.parse(at(12)),
        phase: 'running',
    });
    assert.equal(view.summary, 'Working · 2 steps');
    assert.equal(view.durationLabel, '12s');
    assert.equal(view.steps.at(-1)?.status, 'running');
    assert.equal(view.activeKey, view.steps.at(-1)?.key);
});

test('a run working before its first record syncs reads as working', () => {
    const view = buildRunStepsView({ journal: null, now: 0, phase: 'running' });
    assert.equal(view.summary, 'Working');
    assert.equal(view.stepCount, 0);
});

test('a failed run says which step it failed at', () => {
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
    assert.match(view.summary, /^Failed at .+ · 2 steps$/);
});

test('a run that failed before any step names its reason in plain words, with no step count', () => {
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
    assert.equal(view.summary, 'Failed · No Claude connection');
    assert.doesNotMatch(view.summary, /0 steps|Failed at/);
});

test('without a journal error the failure kind gives the reason, else it just says Failed', () => {
    const kind = buildRunStepsView({
        journal: null,
        now: 0,
        phase: 'failed',
        reason: 'Needs sign-in',
    });
    assert.equal(kind.summary, 'Failed · Needs sign-in');
    assert.equal(buildRunStepsView({ journal: null, now: 0, phase: 'failed' }).summary, 'Failed');
});

test('settled runs with no steps never say 0 steps', () => {
    const outline = {
        durationMs: 1,
        runId: 'run_1',
        startedAt: at(0),
        status: 'failed' as const,
        steps: [],
    };
    assert.equal(
        buildOutlineHeader(outline, 'failed', 'No Claude connection').summary,
        'Failed · No Claude connection'
    );
    assert.equal(buildOutlineHeader(outline, 'interrupted').summary, 'Stopped');
    assert.equal(buildOutlineHeader(outline, 'completed').summary, 'No steps');
});

test('a failure reason keeps its first sentence', () => {
    assert.equal(readFailureReason('Timed out. Try again.'), 'Timed out');
    assert.equal(readFailureReason('  '), null);
    assert.equal(readFailureReason(undefined), null);
});

test('folded calls count one step each', () => {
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
    assert.equal(view.summary, '2 steps');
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
