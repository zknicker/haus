import { expect, test } from 'bun:test';
import {
    type ChatRow,
    agentMessage,
    widgetRow,
    withRunId,
} from './chat-transcript-model.fixture.ts';
import type { TranscriptRow } from './chat-transcript-model.ts';
import { buildTranscriptEntries, getItemRunId } from './chat-transcript-model.ts';

test('interleaved multi-agent rows keep one comment per turn', () => {
    const widgetA = { ...widgetRow('act_a_widget'), runId: 'run_a' } as ChatRow;
    const widgetB = { ...widgetRow('act_b_widget'), runId: 'run_b' } as ChatRow;
    const replyA = withRunId(agentMessage('msg_a', 'Reply A.', false, false), 'run_a');
    const replyB = withRunId(agentMessage('msg_b', 'Reply B.', false, false), 'run_b');

    const entries = buildTranscriptEntries({
        activeReplies: [],
        rows: [widgetA, widgetB, replyA, replyB],
    });

    const agentTurns = entries.filter(
        (entry) => entry.kind === 'turn' && entry.participant === 'agent'
    );
    expect(agentTurns.map((entry) => entry.id)).toEqual(['turn:run_a', 'turn:run_b']);

    for (const entry of agentTurns) {
        if (entry.kind !== 'turn') {
            throw new Error('Expected agent turn entry.');
        }

        expect(
            entry.items.map((item) => (item.kind === 'row' ? item.row.kind : item.kind))
        ).toEqual(['message', 'widget']);
    }
});

test('suffixed per-agent run ids keep one turn identity across live and durable rows', () => {
    const runId = 'run_0198f00d-1111-4222-8333-444455556666_blippy';
    const rows = [
        {
            actor: { id: 'agt_blippy', kind: 'agent' },
            completedAt: null,
            connectsToNext: false,
            connectsToPrevious: false,
            id: `act_${runId}_tool_call1`,
            isFirstInGroup: true,
            kind: 'tool',
            runId,
            sessionKey: 'ses_1',
            spawnedRelationships: [],
            startedAt: '2026-07-07T12:00:01.000Z',
            toolCall: {
                callId: 'call1',
                facts: [],
                label: 'ls',
                name: 'bash',
                status: 'running',
                summaryParts: ['ls'],
            },
        },
        {
            actor: { id: 'agt_blippy', kind: 'agent' },
            connectsToNext: false,
            connectsToPrevious: false,
            id: 'msg_reply',
            isFirstInGroup: true,
            kind: 'message',
            message: {
                content: 'Done.',
                id: 'msg_reply',
                metadata: { runtime: { runId } },
                sender: 'Blippy',
                senderType: 'agent',
                sourceSessionId: null,
                sourceSessionKey: 'ses_1',
                hausAgentId: 'agt_blippy',
                timestamp: '2026-07-07T12:00:05.000Z',
            },
        },
    ] as unknown as TranscriptRow[];

    const items = rows.map((row) => ({ kind: 'row' as const, row }));
    expect(items.map((item) => getItemRunId(item))).toEqual([runId, runId]);

    const entries = buildTranscriptEntries({ activeReplies: [], rows });
    const agentTurns = entries.filter(
        (entry) => entry.kind === 'turn' && entry.participant === 'agent'
    );
    expect(agentTurns).toHaveLength(1);
    expect(agentTurns[0]?.id).toBe(`turn:${runId}`);
});

test('server-provided runId on tool rows wins over id derivation', () => {
    const item = {
        kind: 'row' as const,
        row: {
            actor: { id: 'agt_blippy', kind: 'agent' },
            completedAt: null,
            connectsToNext: false,
            connectsToPrevious: false,
            id: 'act_opaque_row_id',
            isFirstInGroup: true,
            kind: 'tool',
            runId: 'run_from_server_metadata',
            sessionKey: 'ses_1',
            spawnedRelationships: [],
            startedAt: '2026-07-07T12:00:01.000Z',
            toolCall: {
                callId: 'call1',
                facts: [],
                label: 'ls',
                name: 'bash',
                status: 'running',
                summaryParts: ['ls'],
            },
        } as unknown as TranscriptRow,
    };

    expect(getItemRunId(item)).toBe('run_from_server_metadata');
});
