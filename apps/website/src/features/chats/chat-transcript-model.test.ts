import { expect, test } from 'bun:test';
import {
    type ChatRow,
    withResponseId,
    userMessage,
    agentMessage,
    toolRow,
    runtimeNoticeRow,
    turnStatusRow,
    handoffSession,
    durableReplyRow,
    withRunId,
} from './chat-transcript-model.fixture.ts';
import { buildTranscriptEntries } from './chat-transcript-model.ts';

test('clarification tool rows join their turn comment by response id', () => {
    const rows: ChatRow[] = [
        userMessage('user-1', 'Use the tool', false, false),
        withResponseId(toolRow('tool-1', false, false), 'rsp_1'),
        withResponseId(agentMessage('agent-1', 'Done.', false, false), 'rsp_1'),
    ];

    const entries = buildTranscriptEntries({
        activeReplies: [],
        rows,
    });

    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({ kind: 'turn', participant: 'user' });
    expect(entries[1]).toMatchObject({ id: 'turn:rsp_1', kind: 'turn', participant: 'agent' });

    if (entries[1]?.kind !== 'turn') {
        throw new Error('Expected agent turn entry.');
    }

    expect(
        entries[1].items.map((item) => (item.kind === 'row' ? item.row.kind : item.kind))
    ).toEqual(['message', 'tool']);
});

test('buildTranscriptEntries keeps a new run out of the previous run turn entry', () => {
    const nextRunNarration: ChatRow = {
        actor: { id: 'agent-1', kind: 'agent' },
        connectsToNext: false,
        connectsToPrevious: false,
        id: 'act_run_next_message_0',
        isFirstInGroup: true,
        kind: 'message',
        message: {
            actor: { id: 'agent-1', kind: 'agent' },
            content: 'I will inspect the workspace layout before making any changes.',
            id: 'act_run_next_message_0',
            metadata: { runtime: { runId: 'run_next', sessionKey: handoffSession } },
            sender: 'Agent',
            senderType: 'agent',
            sourceSessionId: null,
            sourceSessionKey: handoffSession,
            hausAgentId: 'agent-1',
            timestamp: '2026-05-11T16:00:12.000Z',
        },
    };

    const entries = buildTranscriptEntries({
        activeReplies: [],
        rows: [durableReplyRow(), nextRunNarration],
    });

    const turnEntries = entries.filter((entry) => entry.kind === 'turn');
    expect(turnEntries).toHaveLength(2);
    expect(turnEntries[0]?.items).toHaveLength(1);
    expect(turnEntries[1]?.items).toHaveLength(1);
});

test('buildTranscriptEntries keeps runtime notices as standalone system entries', () => {
    const rows: ChatRow[] = [
        toolRow('tool-1', false, false),
        runtimeNoticeRow('notice-1'),
        agentMessage('agent-1', 'Done.', false, false),
    ];

    const entries = buildTranscriptEntries({
        activeReplies: [],
        rows,
    });

    expect(entries).toHaveLength(3);
    expect(entries[0]).toMatchObject({ kind: 'turn', participant: 'agent' });
    expect(entries[1]).toMatchObject({ id: 'notice-1', kind: 'system' });
    expect(entries[2]).toMatchObject({ kind: 'turn', participant: 'agent' });
});

test('run-matched attachments join the live contribution', () => {
    const liveTool = { ...toolRow('tool-1', false, false), runId: 'run-1' } as ChatRow;
    const entries = buildTranscriptEntries({
        activeReplies: [
            {
                agentId: 'agent-1',
                isThinking: true,
                runId: 'run-1',
                sessionKey: 'session-1',
                startedAt: '2026-05-11T16:00:00.000Z',
                text: 'Working...',
            },
        ],
        rows: [liveTool],
    });

    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ id: 'turn:run-1', kind: 'turn', participant: 'agent' });

    if (entries[0]?.kind !== 'turn') {
        throw new Error('Expected agent turn entry.');
    }

    expect(
        entries[0].items.map((item) => (item.kind === 'row' ? item.row.kind : item.kind))
    ).toEqual(['activeReply', 'tool']);
});

test('buildTranscriptEntries hides active reply when a stopped row is visible', () => {
    const entries = buildTranscriptEntries({
        activeReplies: [
            {
                agentId: 'agent-1',
                isThinking: false,
                runId: 'run-1',
                sessionKey: 'session-1',
                startedAt: '2026-05-11T16:00:00.000Z',
                text: 'Partial answer',
            },
        ],
        rows: [turnStatusRow('stop-1')],
    });

    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ kind: 'turn', participant: 'agent' });

    if (entries[0]?.kind !== 'turn') {
        throw new Error('Expected agent turn entry.');
    }

    expect(entries[0].items.map((item) => (item.kind === 'row' ? item.row.id : item.kind))).toEqual(
        ['stop-1']
    );
});

test('buildTranscriptEntries shows thinking status without a generic activity block', () => {
    const entries = buildTranscriptEntries({
        activeReplies: [
            {
                agentId: 'agent-1',
                isThinking: true,
                runId: 'run-1',
                sessionKey: 'session-1',
                startedAt: '2026-05-11T16:00:00.000Z',
                text: '',
            },
        ],
        rows: [],
    });

    expect(entries).toHaveLength(1);

    if (entries[0]?.kind !== 'turn') {
        throw new Error('Expected agent turn entry.');
    }

    expect(entries[0].items.map((item) => item.kind)).toEqual(['activeStatus']);
    expect(entries[0].items[0]).toMatchObject({
        kind: 'activeStatus',
        status: 'thinking',
    });
});

test('buildTranscriptEntries keeps empty non-thinking replies in thinking status', () => {
    const entries = buildTranscriptEntries({
        activeReplies: [
            {
                agentId: 'agent-1',
                isThinking: false,
                runId: 'run-1',
                sessionKey: 'session-1',
                startedAt: '2026-05-11T16:00:00.000Z',
                text: '',
            },
        ],
        rows: [],
    });

    expect(entries).toHaveLength(1);

    if (entries[0]?.kind !== 'turn') {
        throw new Error('Expected agent turn entry.');
    }

    expect(entries[0].items.map((item) => item.kind)).toEqual(['activeStatus']);
    expect(entries[0].items[0]).toMatchObject({
        kind: 'activeStatus',
        status: 'thinking',
    });
});

test('a streaming post anchors the turn and suppresses the live overlay', () => {
    const post = withRunId(
        agentMessage('msg_run-1_assistant', 'Checking the queue.', false, false),
        'run-1'
    );

    if (post.kind !== 'message') {
        throw new Error('Expected message row.');
    }

    const streamingPost: ChatRow = {
        ...post,
        message: {
            ...post.message,
            metadata: { runtime: { runId: 'run-1', streaming: true } },
        },
    };
    const entries = buildTranscriptEntries({
        activeReplies: [
            {
                agentId: 'agent-1',
                isThinking: true,
                runId: 'run-1',
                sessionKey: 'session-1',
                startedAt: '2026-05-11T16:00:00.000Z',
                text: 'Checking the queue.',
            },
        ],
        rows: [streamingPost],
    });

    expect(entries).toHaveLength(1);

    if (entries[0]?.kind !== 'turn') {
        throw new Error('Expected agent turn entry.');
    }

    expect(entries[0].id).toBe('turn:run-1');
    expect(
        entries[0].items.map((item) => (item.kind === 'row' ? item.row.kind : item.kind))
    ).toEqual(['message']);
});
