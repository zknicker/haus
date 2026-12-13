import { expect, test } from 'bun:test';
import {
    type ChatRow,
    withResponseId,
    agentMessage,
    toolRow,
    widgetRow,
} from './chat-transcript-model.fixture.ts';
import { buildTranscriptEntries } from './chat-transcript-model.ts';

test('an empty reply keeps its own thinking-status entry beside other turns', () => {
    const entries = buildTranscriptEntries({
        activeReplies: [
            {
                agentId: 'agent-1',
                isThinking: true,
                runId: 'run-2',
                sessionKey: 'session-1',
                startedAt: '2026-05-11T16:00:10.000Z',
                text: '',
            },
        ],
        rows: [withResponseId(agentMessage('agent-1', 'Earlier reply.', false, false), 'rsp_1')],
    });

    const agentTurns = entries.filter(
        (entry) => entry.kind === 'turn' && entry.participant === 'agent'
    );
    expect(agentTurns.map((entry) => entry.id)).toEqual(['turn:rsp_1', 'turn:run-2']);

    if (agentTurns[1]?.kind !== 'turn') {
        throw new Error('Expected agent turn entry.');
    }

    expect(agentTurns[1].items.map((item) => item.kind)).toEqual(['activeStatus']);
});

test('buildTranscriptEntries keeps widgets inline inside the agent turn', () => {
    const entries = buildTranscriptEntries({
        activeReplies: [],
        rows: [
            withResponseId(widgetRow('ui-1'), 'rsp_1'),
            withResponseId(agentMessage('agent-1', 'Here is the chart.', false, false), 'rsp_1'),
        ],
    });

    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ kind: 'turn', participant: 'agent' });

    if (entries[0]?.kind !== 'turn') {
        throw new Error('Expected agent turn entry.');
    }

    expect(
        entries[0].items.map((item) => (item.kind === 'row' ? item.row.kind : item.kind))
    ).toEqual(['message', 'widget']);
});

test('buildTranscriptEntries splits agent turns by response identity over gap heuristics', () => {
    const rows: ChatRow[] = [
        withResponseId(toolRow('tool-1', false, false), 'rsp_1'),
        withResponseId(agentMessage('agent-1', 'First reply.', false, false), 'rsp_1'),
        withResponseId(toolRow('tool-2', false, false), 'rsp_2'),
        withResponseId(agentMessage('agent-2', 'Second reply.', false, false), 'rsp_2'),
    ];

    const entries = buildTranscriptEntries({ activeReplies: [], rows });

    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({ id: 'turn:rsp_1', kind: 'turn', participant: 'agent' });
    expect(entries[1]).toMatchObject({ id: 'turn:rsp_2', kind: 'turn', participant: 'agent' });
});

test('buildTranscriptEntries keeps one response together across long gaps', () => {
    const lateReply = withResponseId(agentMessage('agent-1', 'Done late.', false, false), 'rsp_1');

    if (lateReply.kind !== 'message') {
        throw new Error('Expected message row.');
    }

    const rows: ChatRow[] = [
        withResponseId(toolRow('tool-1', false, false), 'rsp_1'),
        {
            ...lateReply,
            message: {
                ...lateReply.message,
                timestamp: '2026-05-11T17:30:00.000Z',
            },
        },
    ];

    const entries = buildTranscriptEntries({ activeReplies: [], rows });

    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ id: 'turn:rsp_1', kind: 'turn', participant: 'agent' });
});
