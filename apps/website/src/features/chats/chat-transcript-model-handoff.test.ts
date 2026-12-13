import { expect, test } from 'bun:test';
import {
    type ChatRow,
    userMessage,
    toolRow,
    runtimeNoticeRow,
    handoffRunId,
    handoffReply,
    runNarrationMessage,
    durableReplyRow,
    runThinkingRow,
} from './chat-transcript-model.fixture.ts';
import { buildTranscriptEntries } from './chat-transcript-model.ts';

test('agent turn entries keep one run-stable id from live streaming to durable rows', () => {
    const streamingOnly = buildTranscriptEntries({
        activeReplies: [handoffReply('', true)],
        rows: [userMessage('message-user', 'hi', false, false)],
    });
    const withWork = buildTranscriptEntries({
        activeReplies: [handoffReply('', true)],
        rows: [
            userMessage('message-user', 'hi', false, false),
            runNarrationMessage('act_run_handoff_message_1', '2026-05-11T16:00:01.000Z'),
            { ...toolRow('act_run_handoff_tool_1', false, false), runId: handoffRunId } as ChatRow,
        ],
    });
    const settled = buildTranscriptEntries({
        activeReplies: [],
        rows: [
            userMessage('message-user', 'hi', false, false),
            runNarrationMessage('act_run_handoff_message_1', '2026-05-11T16:00:01.000Z'),
            { ...toolRow('act_run_handoff_tool_1', false, false), runId: handoffRunId } as ChatRow,
            durableReplyRow(),
        ],
    });

    const ids = [streamingOnly, withWork, settled].map(
        (entries) =>
            entries.find((entry) => entry.kind === 'turn' && entry.participant === 'agent')?.id
    );

    expect(ids).toEqual([`turn:${handoffRunId}`, `turn:${handoffRunId}`, `turn:${handoffRunId}`]);
});

test('the live reply item is suppressed once the durable reply row lands', () => {
    const entries = buildTranscriptEntries({
        activeReplies: [handoffReply('Done. Clouds check the window,')],
        rows: [
            userMessage('message-user', 'hi', false, false),
            runNarrationMessage('act_run_handoff_message_1', '2026-05-11T16:00:01.000Z'),
            durableReplyRow(),
        ],
    });
    const agentTurn = entries.find(
        (entry) => entry.kind === 'turn' && entry.participant === 'agent'
    );
    const itemKinds = agentTurn?.kind === 'turn' ? agentTurn.items.map((item) => item.kind) : [];

    expect(itemKinds.filter((kind) => kind === 'activeReply')).toHaveLength(0);
});

test('duplicate thinking text is hidden when it matches the active reply', () => {
    const entries = buildTranscriptEntries({
        activeReplies: [handoffReply('Done. Clouds check the window,')],
        rows: [runThinkingRow('Done. Clouds')],
    });
    const agentTurn = entries.find(
        (entry) => entry.kind === 'turn' && entry.participant === 'agent'
    );
    const itemLabels =
        agentTurn?.kind === 'turn'
            ? agentTurn.items.map((item) =>
                  item.kind === 'row' && item.row.kind === 'system'
                      ? `${item.row.kind}:${item.row.systemKind}`
                      : item.kind === 'row'
                        ? item.row.kind
                        : item.kind
              )
            : [];

    expect(itemLabels).toEqual(['activeReply']);
});

test('duplicate thinking text is hidden when it matches the durable reply', () => {
    const entries = buildTranscriptEntries({
        activeReplies: [],
        rows: [runThinkingRow('Done. Clouds'), durableReplyRow()],
    });
    const agentTurn = entries.find(
        (entry) => entry.kind === 'turn' && entry.participant === 'agent'
    );
    const itemLabels =
        agentTurn?.kind === 'turn'
            ? agentTurn.items.map((item) =>
                  item.kind === 'row' && item.row.kind === 'system'
                      ? `${item.row.kind}:${item.row.systemKind}`
                      : item.kind === 'row'
                        ? item.row.kind
                        : item.kind
              )
            : [];

    expect(itemLabels).toEqual(['message']);
});

test('agent turns split by a runtime notice keep unique entry ids', () => {
    const entries = buildTranscriptEntries({
        activeReplies: [],
        rows: [
            runNarrationMessage('act_run_handoff_message_1', '2026-05-11T16:00:01.000Z'),
            runtimeNoticeRow('notice-1'),
            runNarrationMessage('act_run_handoff_message_2', '2026-05-11T16:00:08.000Z'),
        ],
    });
    const turnIds = entries.filter((entry) => entry.kind === 'turn').map((entry) => entry.id);

    expect(new Set(turnIds).size).toBe(turnIds.length);
});

test('a crossing completion never inserts above an earlier live contribution', () => {
    const wrenReply = {
        actor: { id: 'agt_wren', kind: 'agent' },
        connectsToNext: false,
        connectsToPrevious: false,
        id: 'msg_wren_reply',
        isFirstInGroup: true,
        kind: 'message',
        runId: 'run_wren',
        message: {
            content: 'Two items stand out.',
            id: 'msg_wren_reply',
            metadata: {
                runtime: { runId: 'run_wren', startedAt: '2026-05-11T16:00:01.000Z' },
            },
            sender: 'Wren',
            senderType: 'agent',
            sourceSessionId: null,
            sourceSessionKey: 'ses_wren',
            hausAgentId: 'agt_wren',
            timestamp: '2026-05-11T16:00:12.000Z',
        },
    } as ChatRow;

    const entries = buildTranscriptEntries({
        activeReplies: [
            {
                agentId: 'agt_otto',
                isThinking: true,
                runId: 'run_otto',
                sessionKey: 'ses_otto',
                startedAt: '2026-05-11T16:00:00.000Z',
                text: 'Still looking around.',
            },
        ],
        rows: [wrenReply],
    });

    const agentTurns = entries.filter(
        (entry) => entry.kind === 'turn' && entry.participant === 'agent'
    );
    expect(agentTurns.map((entry) => entry.id)).toEqual(['turn:run_otto', 'turn:run_wren']);
});
