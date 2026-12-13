import assert from 'node:assert/strict';
import test from 'node:test';
import { groupAgentItems } from './chat-transcript-item-utils.ts';
import {
    narrationMessageRow,
    replyToZach,
    causedOverrides,
    causedRow,
    type ChatRow,
    renderTranscript,
} from './chat-transcript.fixture.tsx';
import { filterPaneSegments } from './pane-segments.ts';

test('ChatTranscript renders the streaming post as one evolving contribution', () => {
    const runId = 'run_0198f00d-1111-4222-8333-444455556666_blippy';
    const postId = `msg_${runId}_assistant`;
    const post = (content: string, streaming: boolean) =>
        ({
            actor: { id: 'blippy', kind: 'agent' },
            connectsToNext: false,
            connectsToPrevious: false,
            id: postId,
            isFirstInGroup: true,
            kind: 'message',
            runId,
            message: {
                hausAgentId: 'blippy',
                content,
                id: postId,
                metadata: { runtime: { runId, sessionKey: 'ses_1', streaming } },
                sender: 'blippy',
                senderType: 'agent',
                sourceSessionId: null,
                sourceSessionKey: 'ses_1',
                timestamp: '2026-07-07T12:00:01.000Z',
            },
        }) as ChatRow;

    const live = renderTranscript([post('Update: halfway there.', true)]);
    assert.equal(live.match(/data-from="assistant"/g)?.length ?? 0, 1);

    const done = renderTranscript([post('All done.', false)]);
    assert.match(done, /All done\./);
    assert.equal(done.match(/data-from="assistant"/g)?.length ?? 0, 1);
});

test('the pane narration slot keeps only the latest update while the turn runs', () => {
    const now = Date.now();
    const segments = filterPaneSegments(
        groupAgentItems([
            {
                kind: 'row',
                row: narrationMessageRow(
                    'act_run-1_message_0',
                    'I will inspect the workspace first.',
                    now - 2000
                ),
            },
            {
                kind: 'row',
                row: narrationMessageRow(
                    'act_run-1_message_1',
                    'The layout matches the map.',
                    now - 1000
                ),
            },
        ])
    );

    assert.equal(segments.length, 1);
    assert.equal(segments[0]?.key, 'narration:run-1');

    const item = segments[0]?.kind === 'item' ? segments[0].item : null;
    assert.ok(item?.kind === 'row' && item.row.kind === 'message');
    assert.equal(item.row.message.content, 'The layout matches the map.');
});

test('the pane keeps changed-files chips standalone while other tool work stays in the drawer', () => {
    const toolRow = (id: string, name: string) =>
        ({
            actor: { id: 'tiny', kind: 'agent' },
            completedAt: '2026-03-31T15:00:01.000Z',
            connectsToNext: false,
            connectsToPrevious: false,
            id,
            isFirstInGroup: true,
            kind: 'tool',
            sessionKey: 'agent:tiny:session-1',
            spawnedRelationships: [],
            startedAt: '2026-03-31T15:00:00.000Z',
            toolCall: {
                callId: null,
                facts: [],
                label: name === 'workspace_changes' ? 'Changed 2 files' : name,
                name,
                status: 'completed',
                summaryParts: ['2 files'],
            },
        }) satisfies ChatRow;

    const segments = filterPaneSegments(
        groupAgentItems([
            { kind: 'row', row: toolRow('act_run-1_tool_1', 'bash') },
            { kind: 'row', row: toolRow('act_run-1_files', 'workspace_changes') },
        ])
    );

    assert.equal(segments.length, 1);
    const segment = segments[0];
    assert.ok(segment?.kind === 'item');
    const item = segment.item;
    assert.ok(item.kind === 'row' && item.row.kind === 'tool');
    assert.equal(item.row.toolCall.name, 'workspace_changes');
    assert.equal(segment.key, 'act_run-1_files');
});

test('the pane drops narration when the run replied in a sibling turn entry', () => {
    const now = Date.now();
    const segments = filterPaneSegments(
        groupAgentItems([
            {
                kind: 'row',
                row: narrationMessageRow(
                    'act_run-1_message_0',
                    'I will inspect the workspace first.',
                    now - 2000
                ),
            },
        ]),
        new Set(['run-1'])
    );

    assert.equal(segments.length, 0);
});

test('ChatTranscript replaces narration with the final reply once it lands', () => {
    const now = Date.now();
    const markup = renderTranscript([
        narrationMessageRow(
            'act_run-1_message_0',
            'I will inspect the workspace first.',
            now - 2000
        ),
        narrationMessageRow('act_run-1_message_1', 'The layout matches the map.', now - 1000),
        {
            actor: { id: 'tiny', kind: 'agent' },
            connectsToNext: false,
            connectsToPrevious: true,
            id: 'msg_run-1_assistant',
            isFirstInGroup: false,
            kind: 'message',
            message: {
                hausAgentId: 'tiny',
                content: 'The workspace looks well organized.',
                id: 'msg_run-1_assistant',
                metadata: { runtime: { runId: 'run-1', sessionKey: 'agent:tiny:session-1' } },
                sender: 'tiny',
                senderType: 'agent',
                sourceSessionId: null,
                sourceSessionKey: 'agent:tiny:session-1',
                timestamp: new Date(now - 500).toISOString(),
            },
        },
    ]);

    assert.match(markup, /The workspace looks well organized\./);
    assert.doesNotMatch(markup, /I will inspect the workspace first\./);
    assert.doesNotMatch(markup, /The layout matches the map\./);
});

test('ChatTranscript badges the avatar with what woke the Agent', () => {
    const markup = renderTranscript([causedRow()], causedOverrides());

    assert.match(markup, /__avatar"><span[^>]*data-message-cause=""[^]*data-automation-keycap/);
    assert.match(markup, /aria-label="Open Trigger: Deploy finished"[^>]*href="[^"]*\/blippy\//);
    const header = /max-w-full items-center gap-2[^>]*>(.*?)<\/div>/.exec(markup)?.[1] ?? '';
    assert.doesNotMatch(header, /Deploy finished/);
});

test('ChatTranscript keeps an ordinary Agent header to its name', () => {
    const row = causedRow();
    const plain = { ...row, message: { ...row.message, cause: null } };
    const context = { ...causedOverrides(), chatId: 'chat-1' };
    const markup = renderTranscript([plain], context);

    assert.doesNotMatch(markup, /Deploy finished|data-automation-keycap|data-message-cause=""/);
    const header = /max-w-full items-center gap-2[^>]*>(.*?)<\/div>/.exec(markup)?.[1] ?? '';
    assert.equal(header.replace(/<[^>]*>/g, ''), 'Blippy');
    assert.match(markup, /data-turn-actions=""[^]*<time[^>]*>12:00 pm<\/time>/);
    assert.match(markup, /aria-label="Open Blippy&#x27;s profile"/);
});

test("ChatTranscript puts a named reply's caption beside the name, then the faded parent, then the bubble", () => {
    const row = causedRow();
    const reply = { ...row, message: { ...row.message, reply: replyToZach() } };
    const markup = renderTranscript([reply], {
        ...causedOverrides(),
        onOpenInlineReply: () => undefined,
    });

    const at = (needle: string) => markup.indexOf(needle);
    assert.doesNotMatch(markup, /Blippy replied to/);
    assert.ok(at('transcript-turn-name') < at('replied to Zach'));
    assert.ok(at('replied to Zach') < at('data-inline-reply-preview'));
    assert.ok(at('data-inline-reply-preview') < at('data-slot="chat-message-assistant"'));
});
