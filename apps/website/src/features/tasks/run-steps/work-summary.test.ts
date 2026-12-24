import assert from 'node:assert/strict';
import test from 'node:test';
import type { AgentExecutionOutline } from '@haus/api';
import { pauseReasons } from '../../members/agent-profile/agent-turn-outcome.ts';
import { buildRunStepsView } from './run-steps-model.ts';
import { at, journal, tool } from './run-steps.fixture.ts';
import { describeWork, readWorkText, summarizeOutline } from './work-summary.ts';
import { wholeRun } from './work-window.ts';

test('thinking leads the counts with how long it thought', () => {
    const thinking = buildRunStepsView({
        journal: journal({
            endedAt: at(25),
            reasoning: [{ endedAt: at(20), id: 'r1', startedAt: at(1), text: 'Weighing it.' }],
        }),
        now: 0,
        phase: 'completed',
    });
    assert.equal(thinking.workCount, 1);
    assert.equal(readWorkText(describeWork(thinking)), 'Worked for 25s · thought for 19s');
    const mostlyThinking = summarizeOutline(
        {
            durationMs: 300_000,
            runId: 'run_1',
            startedAt: at(0),
            status: 'completed',
            steps: [
                outlineStep('s1', 0, 'reasoning', { durationMs: 240_000 }),
                outlineStep('s2', 240_000, 'tool', { toolKind: 'file-read' }),
                outlineStep('s3', 250_000, 'tool', { toolKind: 'web' }),
            ],
        },
        wholeRun,
        'completed'
    );
    assert.equal(
        readWorkText(describeWork(mostlyThinking)),
        'Worked for 5m · thought for 4m, read 1 file, browsed 1 page'
    );
});

test('one patch counts every file it changed, settled or live', () => {
    const outlined = summarizeOutline(
        {
            durationMs: 5000,
            runId: 'run_1',
            startedAt: at(0),
            status: 'completed',
            steps: [
                outlineStep('s1', 0, 'tool', { fileCount: 2, toolKind: 'file-edit' }),
                outlineStep('s2', 2000, 'tool', { toolKind: 'file-edit' }),
            ],
        },
        wholeRun,
        'completed'
    );
    const input = [
        '*** Begin Patch',
        '*** Update File: a.ts',
        '@@',
        '-one',
        '+two',
        '*** Add File: b.ts',
        '+three',
        '*** End Patch',
    ].join('\n');
    const live = buildRunStepsView({
        journal: journal({
            endedAt: at(5),
            tools: [tool({ input: { input }, toolCallId: 'call-patch', toolName: 'apply_patch' })],
        }),
        now: 0,
        phase: 'completed',
    });
    assert.equal(outlined.counts.edit, 3);
    assert.equal(live.counts.edit, 2);
});

test('a stopped stretch says how long it ran before the counts', () => {
    const view = buildRunStepsView({
        journal: journal({
            endedAt: at(12),
            tools: [tool({ input: { path: 'a.ts' }, toolCallId: 'call-read', toolName: 'read' })],
        }),
        now: 0,
        phase: 'interrupted',
    });
    assert.equal(readWorkText(describeWork(view)), 'Stopped after 12s · read 1 file');
    assert.equal(
        readWorkText(describeWork({ ...view, pause: pauseReasons.update })),
        'Paused by a Haus update after 12s · read 1 file'
    );
});

test('a live fold names the command running now and counts only the finished one', () => {
    const view = buildRunStepsView({
        journal: journal({
            status: 'running',
            tools: [
                tool({ input: { command: 'bun install' }, toolCallId: 'call-done' }),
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
    assert.equal(view.steps.length, 1);
    assert.equal(view.steps[0]?.kind, 'group');
    const line = describeWork(view);
    assert.doesNotMatch(readWorkText(line), /2 commands/);
    assert.match(line.lead, /^Running .*bun test.*…$/);
    assert.equal(line.counts, 'ran 1 command');
});

function outlineStep(
    id: string,
    startOffsetMs: number,
    kind: 'reasoning' | 'tool',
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
