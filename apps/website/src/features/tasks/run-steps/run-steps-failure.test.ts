import assert from 'node:assert/strict';
import test from 'node:test';
import { buildRunStepsView, readFailureCause } from './run-steps-model.ts';
import { at, journal, tool } from './run-steps.fixture.ts';
import { describeWork, readWorkText } from './work-summary.ts';

test('a failed run says how long it ran and keeps where it failed for its Alert', () => {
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
    assert.equal(readWorkText(describeWork(view)), 'Failed after 30s · read 1 file, ran 1 command');
});

test('a failed step in a stretch that went on stays off the row', () => {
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
    assert.equal(view.steps[0]?.status, 'failed');
    assert.doesNotMatch(readWorkText(describeWork(view)), /failed/i);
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
    assert.equal(view.failure?.reason, 'No Claude connection');
    assert.equal(view.failure?.step, null);
});

test('without a journal error the failure kind gives the reason, else it just says Failed', () => {
    const kind = buildRunStepsView({
        journal: null,
        now: 0,
        phase: 'failed',
        reason: 'Needs sign-in',
    });
    assert.equal(kind.failure?.reason, 'Needs sign-in');
    assert.equal(
        buildRunStepsView({ journal: null, now: 0, phase: 'failed' }).failure?.reason,
        null
    );
});

test('a failure reason keeps its first sentence, and the full text when that says more', () => {
    assert.deepEqual(readFailureCause('Timed out. Try again.'), {
        detail: 'Timed out. Try again.',
        reason: 'Timed out',
    });
    assert.deepEqual(readFailureCause('Timed out.'), { detail: null, reason: 'Timed out' });
    assert.equal(readFailureCause('  '), null);
    assert.equal(readFailureCause(undefined), null);
});

test('a failure that carries a JSON payload reads the message inside it', () => {
    const raw =
        'API Error: 529 {"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}';
    assert.deepEqual(readFailureCause(raw), { detail: raw, reason: 'Overloaded' });
    const flat = '{"message":"Model not found."}';
    assert.deepEqual(readFailureCause(flat), { detail: flat, reason: 'Model not found' });
    const cut = 'API Error: 529 {"type":"error"';
    assert.deepEqual(readFailureCause(cut), { detail: null, reason: cut });
});
