import assert from 'node:assert/strict';
import test from 'node:test';
import type { AgentExecutionJournal } from '@haus/api';
import { renderToStaticMarkup } from 'react-dom/server';
import { buildRunStepsView, type RunStepsPhase } from './run-steps-model.ts';
import { at, journal, tool } from './run-steps.fixture.ts';
import { RunSteps } from './run-steps.tsx';
import { summarizeOutline } from './work-summary.ts';
import { wholeRun } from './work-window.ts';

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

const live = journal({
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
});

test('a live stretch is one collapsed row with a spinner, its current step, and its counts', () => {
    const markup = render(live, 'running', { expanded: false, now: at(12) });
    assert.match(markup, /data-run-phase="running"/);
    assert.match(rootTrigger(markup), /aria-expanded="false"/);
    assert.match(markup, /spinner/);
    assert.match(markup, /Running [^<]*sleep 20[^<]*…/);
    assert.match(markup, /Read 1 file, ran 1 command/);
});

test('a live stretch opened by hand lists its steps with the running one active', () => {
    const markup = render(live, 'running', { expanded: true, now: at(12) });
    assert.match(rootTrigger(markup), /aria-expanded="true"/);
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

test('a finished stretch folds to what it did, fit to its text', () => {
    const markup = render(finished, 'completed');
    assert.match(markup, /data-run-phase="completed"/);
    assert.match(markup, />Read 1 file, ran 1 command</);
    assert.match(rootTrigger(markup), /aria-expanded="false"/);
    assert.doesNotMatch(markup, /class="text-shimmer|spinner/);
    assert.match(markup, /class="[^"]*\bw-fit\b[^"]*" data-run-phase="completed"/);
    assert.doesNotMatch(markup, /chat-card-width/);
});

test('an open stretch takes the card width', () => {
    const markup = render(finished, 'completed', { expanded: true });
    assert.match(markup, /class="[^"]*max-w-\(--chat-card-width\)/);
});

test('a failed run keeps its failure on the collapsed row', () => {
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
    assert.match(rootTrigger(markup), /aria-expanded="false"/);
    assert.match(
        markup,
        /<span class="text-danger">Failed<\/span> at [^<]+<span class="text-muted"> · Read 1 file, ran 1 command/
    );
});

test('a failed step in finished work shows on the row in danger', () => {
    const markup = render(
        journal({
            tools: [
                tool({
                    error: 'exit 1',
                    input: { command: 'bun test' },
                    status: 'failed',
                    toolCallId: 'call-test',
                }),
            ],
        }),
        'completed'
    );
    assert.match(markup, /Ran 1 command<span class="text-danger"> · [^<]+ failed<\/span>/);
});

test('a stopped run says so without reading as a failure', () => {
    const markup = render(finished, 'interrupted');
    assert.match(markup, /Stopped<span class="text-muted"> · Read 1 file, ran 1 command/);
    assert.doesNotMatch(markup, /text-danger/);
});

test('a folded settled stretch reads its row from the outline and holds no steps yet', () => {
    const markup = renderToStaticMarkup(
        <RunSteps
            expanded={false}
            onExpandedChange={() => undefined}
            steps={null}
            summary={summarizeOutline(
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
                wholeRun,
                'failed'
            )}
        />
    );
    assert.match(
        markup,
        /Failed<\/span> at Ran bun test<span class="text-muted"> · Ran 2 commands/
    );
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

function render(
    source: AgentExecutionJournal,
    phase: RunStepsPhase,
    options: { expanded?: boolean; now?: string } = {}
) {
    const view = buildRunStepsView({
        journal: source,
        now: Date.parse(options.now ?? at(90)),
        phase,
    });
    return renderToStaticMarkup(
        <RunSteps
            activeKey={view.activeKey}
            expanded={options.expanded ?? false}
            onExpandedChange={() => undefined}
            steps={view.steps}
            summary={view}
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
    return markup.match(/<button[^>]*reasoning__trigger[^>]*>/)?.[0] ?? '';
}

function stepTriggers(markup: string) {
    return markup.match(/<button[^>]*chat-tool__trigger[^>]*>/g) ?? [];
}
