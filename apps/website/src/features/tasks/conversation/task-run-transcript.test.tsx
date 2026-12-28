import assert from 'node:assert/strict';
import test from 'node:test';
import type { AgentExecutionOutline } from '@haus/api';
import type { TaskRun } from '../../../hooks/tasks/task-runs.ts';
import type { TranscriptRow } from '../../chats/chat-transcript-model.ts';
import {
    buildBrokenTranscriptEntries,
    ChatTranscriptPresentation,
} from '../../chats/chat-transcript.tsx';
import {
    renderTaskRowLead,
    renderTaskTurnLead,
    type TaskRunTranscript,
    TaskRunTranscriptProvider,
    TaskTrailingRuns,
} from './task-run-leads.tsx';
import { placeTaskRuns, readTurnBreaks } from './task-run-placement.ts';
import { messageRow, renderTranscript, transcriptContext } from './task-run-transcript.fixture.tsx';

const rows: TranscriptRow[] = [
    messageRow('msg_ask', 'participant', 'Profile the export', at(1)),
    messageRow('msg_reply', 'agent', 'Found the slow query.', at(30), 'run_1'),
];

test('a Task transcript puts a run block under the name above its message, and trails the running run', () => {
    const markup = renderTask(
        rows,
        transcript(rows, [
            { endedAt: at(22), runId: 'run_1', startedAt: at(2), status: 'completed' },
            { runId: 'run_2', status: 'running' },
        ])
    );
    const name = markup.indexOf('>Task<');
    const settled = markup.indexOf('data-task-run-lead="run_1"');
    const reply = markup.indexOf('Found the slow query.');
    const running = markup.indexOf('data-task-run-lead="run_2"');
    assert.ok(name >= 0 && settled > name, 'the settled block sits under the agent name');
    assert.ok(reply > settled, 'the settled block sits above its message');
    assert.ok(running > reply, 'the running block trails the last row');
    assert.match(markup, /Worked for <span[^>]*>20s<\/span> · read 1 file, ran 1 command/);
    assert.match(markup, /Working/);
});

test('a run that posts twice shows one collapsed row before each message, prose in full', () => {
    const replies: TranscriptRow[] = [
        messageRow('msg_ask', 'participant', 'Profile the export', at(1)),
        messageRow('msg_plan', 'agent', 'Reading the export first.', at(3), 'run_1'),
        messageRow('msg_done', 'agent', 'Found the slow query.', at(30), 'run_1'),
    ];
    const markup = renderTask(
        replies,
        transcript(replies, [
            { endedAt: at(31), runId: 'run_1', startedAt: at(2), status: 'completed' },
        ])
    );
    const order = [
        ' · read 1 file<',
        'Reading the export first.',
        ' · ran 1 command<',
        'Found the slow query.',
    ].map((marker) => markup.indexOf(marker));
    assert.ok(
        order.every((index) => index >= 0),
        String(order)
    );
    assert.deepEqual(
        order,
        [...order].sort((left, right) => left - right)
    );
    assert.equal(markup.match(/data-task-run-lead="run_1"/g)?.length, 2);
});

test('a run between two person messages splits their turn and lands between them', () => {
    const asks: TranscriptRow[] = [
        messageRow('msg_1', 'participant', 'First ask', '2026-12-02T18:46:40.100Z'),
        messageRow('msg_2', 'participant', 'Second ask', '2026-12-02T18:53:09.000Z'),
        messageRow('msg_3', 'participant', 'Third ask', '2026-12-02T18:53:57.000Z'),
    ];
    const markup = renderTask(
        asks,
        transcript(asks, [
            failed('run_LKq', '2026-12-02T18:46:40.163Z'),
            failed('run_7k2', '2026-12-02T18:53:42.000Z'),
            failed('run_UAQ', '2026-12-02T18:54:31.000Z'),
        ])
    );
    const order = [
        'First ask',
        'data-task-run-lead="run_LKq"',
        'Second ask',
        'data-task-run-lead="run_7k2"',
        'Third ask',
        'data-task-run-lead="run_UAQ"',
        'data-task-run-failure="run_UAQ"',
    ].map((marker) => markup.indexOf(marker));
    assert.ok(order.every((index) => index >= 0));
    assert.deepEqual(
        order,
        [...order].sort((left, right) => left - right)
    );
    assert.equal(markup.match(/data-run-failure="failed"/g)?.length, 3);
});

test('a Captain chat renders no run blocks and merges consecutive person messages', () => {
    const asks: TranscriptRow[] = [
        messageRow('msg_2', 'participant', 'Second ask', '2026-12-02T18:53:09.000Z'),
        messageRow('msg_3', 'participant', 'Third ask', '2026-12-02T18:53:57.000Z'),
    ];
    const markup = renderTranscript(
        <ChatTranscriptPresentation renderContext={transcriptContext()} rows={[...rows, ...asks]} />
    );
    assert.doesNotMatch(markup, /data-task-run-lead/);
    assert.doesNotMatch(markup, /chain-of-thought/);
    const userTurns = (turnBreaks?: ReadonlySet<string>) =>
        buildBrokenTranscriptEntries(asks, turnBreaks).map((entry) =>
            entry.kind === 'turn' ? entry.items.length : 0
        );
    assert.deepEqual(userTurns(), [2]);
    assert.deepEqual(userTurns(new Set(['msg_3'])), [1, 1]);
});

function renderTask(transcriptRows: TranscriptRow[], value: TaskRunTranscript) {
    return renderTranscript(
        <TaskRunTranscriptProvider value={value}>
            <ChatTranscriptPresentation
                renderContext={transcriptContext()}
                renderRowLead={renderTaskRowLead}
                renderTurnLead={renderTaskTurnLead}
                rows={transcriptRows}
                trailingContent={<TaskTrailingRuns />}
                turnBreaks={value.turnBreaks}
            />
        </TaskRunTranscriptProvider>
    );
}

function transcript(transcriptRows: TranscriptRow[], runs: TaskRun[]) {
    const placement = placeTaskRuns({
        hasOlderHistory: false,
        messages: transcriptRows.flatMap((row) =>
            row.kind === 'message'
                ? [
                      {
                          author: {
                              kind: row.actor?.kind === 'agent' ? 'agent' : 'human',
                          } as const,
                          createdAt: row.message.timestamp,
                          id: row.id,
                          runId: row.runId ?? null,
                      },
                  ]
                : []
        ),
        runs,
    });
    const outlines = new Map(runs.map((run) => [run.runId, outline(run.runId)]));
    const value: TaskRunTranscript = {
        agentId: 'agt_task',
        outlines,
        placement,
        serverId: 'srv_1',
        task: { computerId: null, id: 'tsk_1', model: null },
        turnBreaks: new Set(readTurnBreaks(placement, outlines)),
    };
    return value;
}

function outline(runId: string) {
    const value: AgentExecutionOutline = {
        durationMs: 20_000,
        runId,
        startedAt: at(2),
        status: 'completed',
        steps: [
            {
                depth: 0,
                id: 's1',
                kind: 'tool',
                label: 'Read export.ts',
                startOffsetMs: 0,
                status: 'completed',
                toolKind: 'file-read',
            },
            {
                depth: 0,
                id: 's2',
                kind: 'tool',
                label: 'Ran bun test',
                startOffsetMs: 10_000,
                status: 'completed',
                toolKind: 'shell',
            },
        ],
    };
    return value;
}

function failed(runId: string, startedAt: string) {
    const run: TaskRun = {
        endedAt: startedAt,
        failureKind: 'authentication',
        runId,
        startedAt,
        status: 'failed',
    };
    return run;
}

function at(second: number) {
    return new Date(Date.UTC(2026, 11, 1, 10, 0, second)).toISOString();
}
