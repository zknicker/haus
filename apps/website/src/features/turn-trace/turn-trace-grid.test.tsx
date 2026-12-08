import assert from 'node:assert/strict';
import test from 'node:test';
import type { AgentExecutionJournal } from '@haus/api';
import { renderToStaticMarkup } from 'react-dom/server';
import { TurnTraceCallBody } from './turn-trace-call-body.tsx';
import { TraceNested } from './turn-trace-depth.tsx';
import { TurnTraceFooter } from './turn-trace-footer.tsx';
import { TraceBody } from './turn-trace-grid.tsx';
import { TurnTraceScopeProvider } from './turn-trace-scope.tsx';
import { TurnTraceSteps } from './turn-trace-steps-view.tsx';
import { call, journal } from './turn-trace-test-fixtures.ts';
import { buildTurnTraceView } from './turn-trace-view.ts';
import { TurnTracePresentation } from './turn-trace.tsx';

const nested: AgentExecutionJournal = journal(
    'run-grid',
    ['00:00.000', '00:30.000'],
    [
        call('read', 'Read', ['00:00.500', '00:01.800'], { file_path: 'README.md' }),
        call(
            'task',
            'Agent',
            ['00:02.000', '00:28.000'],
            { description: 'Count files' },
            {
                status: 'failed',
                subagent: {
                    label: 'Count files',
                    startedAt: '2026-10-06T17:00:02.000Z',
                    status: 'failed',
                },
            }
        ),
        call(
            'child-ok',
            'Bash',
            ['00:03.000', '00:05.000'],
            { command: 'ls' },
            { parentToolCallId: 'task' }
        ),
        call(
            'child-bad',
            'Bash',
            ['00:06.000', '00:09.000'],
            { command: 'find packages -type f | wc -l' },
            { error: 'No such file', parentToolCallId: 'task', status: 'failed' }
        ),
    ]
);

test('rows nest by depth with a leader each, failed rows carry danger bars, and bodies hold no rows', () => {
    const markup = render(nested);
    const rows = markup.match(/data-trace-row/g)?.length ?? 0;

    assert.match(markup, /data-trace-row[^>]*style="--trace-depth:0;--trace-indent:0rem"/);
    assert.match(markup, /data-trace-row[^>]*style="--trace-depth:1;--trace-indent:0.75rem"/);
    assert.equal(markup.match(/data-trace-leader(?!-)/g)?.length, rows);
    assert.equal(markup.match(/<button[^>]*bg-trace-row-danger[^>]*>/g)?.length, 2);
    assert.match(markup, /data-trace-bar="file"/);
    assert.match(markup, /data-trace-bar="danger"/);
    for (const body of markup.match(/<div[^>]*data-trace-body[\s\S]*?<\/div>/g) ?? []) {
        assert.doesNotMatch(body, /data-trace-row/);
    }
});

test('bars pulse only while the turn runs', () => {
    const live = render(
        journal(
            'run-live',
            ['00:00.000'],
            [call('live', 'Bash', ['00:01.000'], { command: 'sleep 9' }, { status: 'running' })],
            { status: 'running' }
        )
    );
    assert.match(live, /motion-safe:animate-pulse/);
    assert.doesNotMatch(render(nested), /animate-pulse/);
});

test('the footer states each total once, and flips Running to Done', () => {
    const totals = {
        calls: 5,
        callsByKind: {},
        durationMs: 40_000,
        failed: 1,
        images: 0,
        isRunning: true,
        subagents: 1,
    };
    const running = renderToStaticMarkup(<TurnTraceFooter totals={totals} />);
    assert.match(running, /data-trace-stat="Running"[\s\S]*?>40s</);
    assert.doesNotMatch(running, /Done|Images/);
    assert.match(running, /data-trace-stat="Sub-agent"/);
    const done = renderToStaticMarkup(<TurnTraceFooter totals={{ ...totals, isRunning: false }} />);
    assert.match(done, /data-trace-stat="Done"[\s\S]*?>40s</);
    assert.doesNotMatch(done, /Running/);
});

function render(source: AgentExecutionJournal) {
    const trace = renderToStaticMarkup(
        <TurnTracePresentation
            access="journal"
            isPending={false}
            presentation={{ journal: source, kind: 'available' }}
        />
    );
    const view = buildTurnTraceView(source, [], Date.parse(source.endedAt ?? source.startedAt));
    const subagent = view.steps.find((step) => step.kind === 'subagent');
    if (!subagent) {
        return trace;
    }
    const failed = subagent.children.find(
        (step) => step.kind === 'call' && step.status === 'failed'
    );
    return (
        trace +
        renderToStaticMarkup(
            <TurnTraceScopeProvider scope={{ axisMs: 30_000, workspace: null }}>
                <TraceNested>
                    <TurnTraceSteps steps={subagent.children} />
                </TraceNested>
                {failed?.kind === 'call' ? (
                    <TraceBody>
                        <TurnTraceCallBody tool={failed.tool} />
                    </TraceBody>
                ) : null}
            </TurnTraceScopeProvider>
        )
    );
}
