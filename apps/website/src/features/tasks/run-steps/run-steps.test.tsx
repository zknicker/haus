import assert from 'node:assert/strict';
import test from 'node:test';
import type { AgentExecutionJournal } from '@haus/api';
import { renderToStaticMarkup } from 'react-dom/server';
import { buildOutlineHeader, buildRunStepsView, type RunStepsPhase } from './run-steps-model.ts';
import { at, journal, tool } from './run-steps.fixture.ts';
import { RunSteps } from './run-steps.tsx';

const finished = journal({
    endedAt: at(64),
    tools: [
        tool({
            input: { path: 'src/a.ts' },
            output: 'one',
            toolCallId: 'call-read',
            toolName: 'read',
        }),
        tool({ input: { command: 'bun test' }, output: 'ok', toolCallId: 'call-test' }),
    ],
});

test('a running run is open, its newest step shimmers, and output stays closed', () => {
    const markup = render(
        journal({
            status: 'running',
            tools: [
                tool({ input: { path: 'src/a.ts' }, toolCallId: 'call-read', toolName: 'read' }),
                tool({
                    endedAt: undefined,
                    input: { command: 'sleep 20' },
                    startedAt: at(5),
                    status: 'running',
                    toolCallId: 'call-live',
                }),
            ],
        }),
        'running',
        at(12)
    );
    assert.match(markup, /data-run-phase="running"/);
    assert.match(markup, /Working · 2 steps/);
    assert.match(rootTrigger(markup), /aria-expanded="true"/);
    assert.match(markup, /sleep 20/);
    assert.match(
        markup,
        /data-active="true"[^>]*data-step-status="running"[^>]*chat-tool--running/
    );
    assert.equal(markup.match(/data-active="true"/g)?.length, 1);
    assert.doesNotMatch(markup, /code-block/);
    const triggers = stepTriggers(markup);
    assert.equal(triggers.length, 2);
    assert.ok(triggers.every((trigger) => /aria-expanded="false"/.test(trigger)));
});

test('a finished run folds to how long it worked and its step count', () => {
    const markup = render(finished, 'completed');
    assert.match(markup, /data-run-phase="completed"/);
    assert.match(markup, />Worked for 1m 4s · 2 steps</);
    assert.match(rootTrigger(markup), /aria-expanded="false"/);
    assert.doesNotMatch(markup, /class="text-shimmer/);
    assert.match(markup, /class="[^"]*\bw-fit\b[^"]*" data-run-phase="completed"/);
    assert.doesNotMatch(markup, /chat-card-width/);
});

test('an open run takes the card width', () => {
    const markup = render(finished, 'running');
    assert.match(markup, /class="[^"]*max-w-\(--chat-card-width\)/);
});

test('a failed run names where it failed and marks that step', () => {
    const markup = render(
        journal({
            endedAt: at(30),
            status: 'failed',
            tools: [
                tool({ input: { path: 'src/a.ts' }, toolCallId: 'call-read', toolName: 'read' }),
                tool({
                    error: 'exit 1',
                    input: { command: 'bun test' },
                    status: 'failed',
                    toolCallId: 'call-test',
                }),
            ],
        }),
        'failed'
    );
    assert.match(markup, /data-run-phase="failed"/);
    assert.match(markup, /<span class="text-danger">Failed<\/span> at [^<]+ · 2 steps/);
    assert.match(markup, /data-step-status="failed"/);
});

test('a stopped run says so without reading as a failure', () => {
    const markup = render(finished, 'interrupted');
    assert.match(markup, /Stopped after 2 steps/);
    assert.doesNotMatch(markup, /text-danger/);
});

test('a folded settled run reads its header from the outline and holds no steps yet', () => {
    const markup = renderToStaticMarkup(
        <RunSteps
            expanded={false}
            header={buildOutlineHeader(
                {
                    durationMs: 64_000,
                    runId: 'run_1',
                    startedAt: at(0),
                    status: 'failed',
                    steps: [
                        outlineStep('s1', 'tool', 'completed', 'Read a.ts'),
                        outlineStep('s2', 'reasoning', 'completed', 'Thought'),
                        outlineStep('s3', 'tool', 'failed', 'Ran bun test'),
                    ],
                },
                'failed'
            )}
            onExpandedChange={() => undefined}
            steps={null}
        />
    );
    assert.match(markup, /Failed<\/span> at Ran bun test · 3 steps · 1m 4s/);
    assert.match(rootTrigger(markup), /aria-expanded="false"/);
    assert.equal(stepTriggers(markup).length, 0);
});

test('a run that failed before any step is one line with no disclosure', () => {
    const markup = render(
        journal({
            error: { message: 'No Claude connection. Connect one in Settings → Models.' },
            status: 'failed',
        }),
        'failed'
    );
    assert.match(markup, /<span class="text-danger">Failed<\/span> · No Claude connection</);
    assert.doesNotMatch(markup, /0 steps|Failed at|chain-of-thought|disclosure__indicator|<button/);
    assert.doesNotMatch(markup, /chat-tool|border/);
    assert.equal(markup.match(/text-danger/g)?.length, 2);
    assert.match(markup, /class="[^"]*\bw-fit\b/);
});

function render(source: AgentExecutionJournal, phase: RunStepsPhase, now = at(90)) {
    const view = buildRunStepsView({ journal: source, now: Date.parse(now), phase });
    return renderToStaticMarkup(
        <RunSteps
            activeKey={view.activeKey}
            expanded={phase === 'running'}
            header={view}
            onExpandedChange={() => undefined}
            steps={view.steps}
        />
    );
}

function outlineStep(
    id: string,
    kind: 'reasoning' | 'tool',
    status: 'completed' | 'failed',
    label: string
) {
    return {
        depth: 0,
        durationMs: 1000,
        id,
        kind,
        label,
        startOffsetMs: 0,
        status,
        ...(kind === 'tool' ? { toolKind: 'shell' as const } : {}),
    };
}

function rootTrigger(markup: string) {
    return markup.match(/<button[^>]*chain-of-thought__trigger[^>]*>/)?.[0] ?? '';
}

function stepTriggers(markup: string) {
    return markup.match(/<button[^>]*chat-tool__trigger[^>]*>/g) ?? [];
}
