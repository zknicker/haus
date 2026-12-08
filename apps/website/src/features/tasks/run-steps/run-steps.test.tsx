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

test('a live stretch is one collapsed row whose shimmering current step is the status', () => {
    const markup = render(live, 'running', { expanded: false, now: at(12) });
    assert.match(markup, /data-run-phase="running"/);
    assert.match(markup, /data-slot="reasoning"[^>]*data-status="streaming"/);
    assert.match(rootTrigger(markup), /aria-expanded="false"/);
    assert.match(markup, /reasoning__trigger[^>]*><span[^>]*reasoning__label/);
    assert.doesNotMatch(markup, /reasoning__loader|spinner/);
    assert.equal(triggerMarks(markup), 1);
    assert.match(markup, /text-shimmer__text[^>]*>Running [^<]*sleep 20[^<]*…<\/span>/);
    assert.match(markup, /<\/span><\/span> · read 1 file<\/span>/);
});

test('a live stretch opened by hand lists its steps with the running one active', () => {
    const markup = render(live, 'running', { expanded: true, now: at(12) });
    assert.match(rootTrigger(markup), /aria-expanded="true"/);
    assert.equal(markup.match(/aria-current="step"/g)?.length, 1);
    assert.match(
        markup,
        /aria-current="step"[^>]*data-status="active"(?:(?!<li).)*data-step-status="running"/
    );
    assert.doesNotMatch(markup, /code-block/);
    const triggers = stepTriggers(markup);
    assert.equal(triggers.length, 2);
    assert.ok(triggers.every((trigger) => /aria-expanded="false"/.test(trigger)));
    assert.doesNotMatch(steps(markup), /text-shimmer/);
});

test('opened steps are quiet rows, each led by its kind on the list mark', () => {
    const markup = render(
        journal({
            endedAt: at(64),
            reasoning: [{ endedAt: at(2), id: 'r1', startedAt: at(1), text: 'Weighing it.' }],
            tools: [
                tool({
                    input: { path: 'src/a.ts' },
                    startedAt: at(3),
                    toolCallId: 'r-a',
                    toolName: 'read',
                }),
                tool({
                    input: { path: 'src/b.ts' },
                    startedAt: at(4),
                    toolCallId: 'r-b',
                    toolName: 'read',
                }),
                tool({ input: { command: 'bun test' }, startedAt: at(6), toolCallId: 'call-test' }),
            ],
        }),
        'completed',
        { expanded: true }
    );
    const items =
        markup.match(
            /<li[^>]*chain-of-thought__step[\s\S]*?(?=<li[^>]*chain-of-thought__step|<\/ol>)/g
        ) ?? [];
    assert.equal(items.length, 3);
    assert.match(items[1] ?? '', /chat-tool-group/);
    for (const item of items) {
        assert.match(item, /chain-of-thought__step-glyph--complete"><svg/);
    }
    assert.doesNotMatch(markup, /chat-tool__status|data-slot="chain-of-thought-check"/);
});

test('a finished stretch folds to how long it worked and what it did, fit to its text', () => {
    const markup = render(finished, 'completed');
    assert.match(markup, /data-run-phase="completed"/);
    assert.match(
        markup,
        />Worked for <span[^>]*reasoning__duration[^>]*>1m 4s<\/span> · read 1 file, ran 1 command</
    );
    assert.match(rootTrigger(markup), /aria-expanded="false"/);
    assert.doesNotMatch(markup, /class="text-shimmer|spinner/);
    assert.match(markup, /class="[^"]*\bw-fit\b[^"]*" data-run-phase="completed"/);
    assert.doesNotMatch(markup, /chat-card-width/);
});

test('an open stretch takes the card width', () => {
    const markup = render(finished, 'completed', { expanded: true });
    assert.match(markup, /class="[^"]*max-w-\(--chat-card-width\)/);
});

test('a failed run says how long it ran in the stock error state, with no mark or red', () => {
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
    assert.match(markup, /data-slot="reasoning"[^>]*data-status="error"/);
    assert.match(rootTrigger(markup), /aria-expanded="false"/);
    assert.match(markup, />Failed after <span[^>]*>30s<\/span> · read 1 file, ran 1 command</);
    assert.doesNotMatch(markup, /text-danger/);
    assert.equal(triggerMarks(markup), 1);
});

test('a failed step in finished work shows only in the opened list, in the stock error state', () => {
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
        'completed',
        { expanded: true }
    );
    assert.match(label(markup), /Worked/);
    assert.doesNotMatch(label(markup), /failed|text-danger/i);
    assert.match(markup, /chain-of-thought__step-glyph--error/);
});

test('a stopped run says so without reading as a failure', () => {
    const markup = render(finished, 'interrupted');
    assert.match(markup, /data-slot="reasoning"[^>]*data-status="stopped"/);
    assert.match(markup, />Stopped after <span[^>]*>1m 4s<\/span> · read 1 file, ran 1 command</);
    assert.doesNotMatch(markup, /text-danger/);
    assert.equal(triggerMarks(markup), 1);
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
        />Failed after <span[^>]*>1m 4s<\/span> · thought for 1s, ran 2 commands</
    );
    assert.match(rootTrigger(markup), /aria-expanded="false"/);
    assert.equal(stepTriggers(markup).length, 0);
});

test('a revealed failed step opens its output in the list', () => {
    const view = buildRunStepsView({
        journal: journal({
            endedAt: at(30),
            status: 'failed',
            tools: [
                tool({
                    error: 'exit 1',
                    input: { command: 'bun test' },
                    output: 'boom',
                    status: 'failed',
                    toolCallId: 'call-test',
                }),
            ],
        }),
        now: Date.parse(at(90)),
        phase: 'failed',
    });
    const markup = renderToStaticMarkup(
        <RunSteps
            expanded
            onExpandedChange={() => undefined}
            revealKey={view.failure?.step?.key ?? null}
            steps={view.steps}
            summary={view}
        />
    );
    assert.deepEqual(
        stepTriggers(markup).map((trigger) => /aria-expanded="true"/.test(trigger)),
        [true]
    );
});

test('a stopped run with no work is one plain line with no disclosure', () => {
    const markup = render(journal({ endedAt: at(12), status: 'interrupted' }), 'interrupted');
    assert.match(markup, /<p[^>]*>Stopped after 12s<\/p>/);
    assert.doesNotMatch(markup, /chain-of-thought|disclosure__indicator|<button|<svg/);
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

function triggerMarks(markup: string) {
    const trigger = markup.match(/<button[^>]*reasoning__trigger[\s\S]*?<\/button>/)?.[0] ?? '';
    return trigger.match(/<svg/g)?.length ?? 0;
}

function label(markup: string) {
    return markup.match(/<span[^>]*reasoning__label[\s\S]*?<\/button>/)?.[0] ?? '';
}

function rootTrigger(markup: string) {
    return markup.match(/<button[^>]*reasoning__trigger[^>]*>/)?.[0] ?? '';
}

function steps(markup: string) {
    return markup.slice(markup.indexOf('reasoning__content'));
}

function stepTriggers(markup: string) {
    return markup.match(/<button[^>]*chat-tool__trigger[^>]*>/g) ?? [];
}
