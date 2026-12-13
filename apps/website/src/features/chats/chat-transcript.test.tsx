import assert from 'node:assert/strict';
import test from 'node:test';
import { getActiveReplyDisplayText } from './chat-transcript-agent-segments.tsx';
import { resolveMentionAgentId } from './chat-transcript-turn-header.tsx';
import { type ChatRow, renderTranscript } from './chat-transcript.fixture.tsx';
import { withLocalTimelineMessageMetadata } from './local-timeline-message.ts';

test('ChatTranscript renders hover time and copy action without session or usage badges', () => {
    const markup = renderTranscript([
        {
            actor: { id: 'tiny', kind: 'agent' },
            connectsToNext: false,
            connectsToPrevious: false,
            id: 'message-1',
            isFirstInGroup: true,
            kind: 'message',
            message: {
                hausAgentId: 'tiny',
                content: 'Investigating the issue now.',
                id: 'message-1',
                metadata: {
                    model: 'openrouter/anthropic/claude-3.7-sonnet',
                    usage: {
                        cacheRead: 28_672,
                        input: 524,
                        output: 35,
                        total: 29_231,
                    },
                },
                sender: 'Tiny',
                senderType: 'agent',
                sourceSessionId: 'session-9f83ac',
                sourceSessionKey: 'agent:tiny:discord:channel:session-9f83ac',
                timestamp: '2026-03-31T15:00:00.000Z',
            },
        },
    ]);

    assert.doesNotMatch(markup, /claude-3\.7-sonnet/);
    assert.doesNotMatch(markup, /in 524/);
    assert.doesNotMatch(markup, /cached 29k/);
    assert.doesNotMatch(markup, /total 29k/);
    assert.match(markup, /data-slot="message-scroller"/);
    assert.match(markup, /data-slot="message-scroller-item"/);
    assert.match(markup, /data-slot="chat-message-content"/);
    assert.doesNotMatch(markup, /opacity:0;transform/);
    assert.match(markup, /aria-label="Copy"/);
    assert.doesNotMatch(markup, /aria-label="View session"/);
    assert.doesNotMatch(markup, /Agent idle/);
    assert.doesNotMatch(markup, /aria-label="Collapse message"/);
    assert.doesNotMatch(markup, /session 9f83ac/);
});

test('ChatTranscript mutes deleted authors and labels their historical messages', () => {
    const rows: ChatRow[] = [
        {
            actor: { id: 'agent-deleted', kind: 'agent' },
            connectsToNext: false,
            connectsToPrevious: false,
            id: 'message-deleted',
            isFirstInGroup: true,
            kind: 'message',
            message: {
                hausAgentId: 'agent-deleted',
                content: 'This history stays readable.',
                id: 'message-deleted',
                sender: 'Cove',
                senderType: 'agent',
                sourceSessionId: null,
                sourceSessionKey: 'hosted:agent-deleted',
                timestamp: '2026-08-10T16:00:00.000Z',
            },
        },
    ];
    const markup = renderTranscript(rows, {
        chatId: 'chat-history',
        composerId: 'chat-history',
        resolveActorProfile: (actor) =>
            actor?.kind === 'agent'
                ? {
                      avatarUrl: '/avatars/cove.png',
                      color: null,
                      deleted: true,
                      id: actor.id,
                      isSelf: false,
                      kind: 'agent',
                      name: 'Cove',
                      availability: { kind: 'none' },
                  }
                : null,
    });

    assert.match(markup, />DELETED</);
    assert.match(markup, /opacity-50 grayscale/);
    assert.match(markup, /text-muted/);
    assert.doesNotMatch(markup, /Mention Cove|Open Cove&#x27;s profile/);
});

test('archived transcripts render agent names without mention actions', () => {
    assert.equal(resolveMentionAgentId('agent-1', 'agent', false), undefined);
    assert.equal(resolveMentionAgentId('agent-1', 'agent', true), 'agent-1');
});

test('ChatTranscript animates only local optimistic user messages', () => {
    const localTimeline: ChatRow[] = [
        {
            actor: { id: 'usr_haus', kind: 'participant' },
            connectsToNext: false,
            connectsToPrevious: false,
            id: 'msg-local',
            isFirstInGroup: true,
            kind: 'message',
            message: {
                content: 'Can you check this?',
                id: 'msg-local',
                metadata: withLocalTimelineMessageMetadata(),
                sender: 'You',
                senderType: 'user',
                sourceSessionKey: '',
                timestamp: '2026-03-31T15:00:00.000Z',
            },
        },
    ];
    const markup = renderTranscript(localTimeline);

    assert.match(markup, /Can you check this\?/);
    assert.match(markup, /data-slot="chat-message-user"/);
    assert.match(markup, /data-slot="pending-chat-message"/);
    assert.doesNotMatch(markup, /aria-label="Copy message"/);
    assert.doesNotMatch(markup, /opacity:0/);
    assert.doesNotMatch(markup, /transform-origin/);
});

test('ChatTranscript renders chat markdown headings and inline markup in message text', () => {
    const markup = renderTranscript([
        {
            actor: { id: 'tiny', kind: 'agent' },
            connectsToNext: false,
            connectsToPrevious: false,
            id: 'message-markdown',
            isFirstInGroup: true,
            kind: 'message',
            message: {
                hausAgentId: 'tiny',
                content:
                    '# Test\n\n## Test 2\n\n### Test 3\nI use **gpt-5.4-mini**, *carefully*, with `OPENAI_API_KEY`, [OpenAI](https://openai.com), www.example.com, <u>raw</u>, and [bad](javascript:alert(1)).',
                id: 'message-markdown',
                sender: 'Tiny',
                senderType: 'agent',
                sourceSessionId: null,
                sourceSessionKey: '',
                timestamp: '2026-03-31T15:00:00.000Z',
            },
        },
    ]);

    assert.match(markup, /<h1>Test<\/h1>/);
    assert.match(markup, /<h2>Test 2<\/h2>/);
    assert.match(markup, /<h3>Test 3<\/h3>/);
    assert.match(markup, /<strong>gpt-5\.4-mini<\/strong>/);
    assert.match(markup, /<em>carefully<\/em>/);
    assert.match(markup, /<code class="markdown__inline-code"[^>]*>OPENAI_API_KEY<\/code>/);
    assert.match(markup, /href="https:\/\/openai\.com\/"/);
    assert.match(markup, /href="http:\/\/www\.example\.com\/"/);
    assert.match(markup, /title="OpenAI"/);
    assert.match(markup, /title="www\.example\.com"/);
    assert.match(markup, /favicon\.ico/);
    assert.match(markup, /&lt;u&gt;raw&lt;\/u&gt;/);
    assert.doesNotMatch(markup, /# Test/);
    assert.doesNotMatch(markup, /href="javascript:/);
});

test('ChatTranscript renders loaded multiline assistant replies as one message block', () => {
    const markup = renderTranscript([
        {
            actor: { id: 'tiny', kind: 'agent' },
            connectsToNext: false,
            connectsToPrevious: false,
            id: 'message-multiline',
            isFirstInGroup: true,
            kind: 'message',
            message: {
                hausAgentId: 'tiny',
                content: 'First line.\nSecond line.\nThird line.',
                id: 'message-multiline',
                sender: 'Tiny',
                senderType: 'agent',
                sourceSessionId: null,
                sourceSessionKey: 'agent:tiny:session-1',
                timestamp: '2026-03-31T15:00:00.000Z',
            },
        },
    ]);

    assert.match(markup, /First line\./);
    assert.match(markup, /Second line\./);
    assert.match(markup, /Third line\./);
    assert.match(markup, /data-slot="chat-message-assistant"/);
    assert.match(markup, /data-slot="chat-message-content"/);
    assert.doesNotMatch(markup, /chat-streaming-text-unit/);
});

test('active reply display text ignores invisible streaming edge whitespace', () => {
    assert.equal(getActiveReplyDisplayText('\n\nDone.\n\n'), 'Done.');
});

test('ChatTranscript keeps tool calls out of the chat pane', () => {
    const rows: ChatRow[] = [
        {
            actor: { id: 'tiny', kind: 'agent' },
            completedAt: '2026-03-31T15:00:01.000Z',
            connectsToNext: true,
            connectsToPrevious: false,
            id: 'tool-1',
            isFirstInGroup: true,
            kind: 'tool',
            sessionKey: 'agent:tiny:session-1',
            spawnedRelationships: [],
            startedAt: '2026-03-31T15:00:00.000Z',
            toolCall: {
                callId: 'call-1',
                facts: [],
                label: 'command -v gog',
                name: 'exec',
                status: 'running',
                summaryParts: ['command -v gog'],
            },
        },
        {
            actor: { id: 'tiny', kind: 'agent' },
            connectsToNext: false,
            connectsToPrevious: true,
            id: 'message-2',
            isFirstInGroup: false,
            kind: 'message',
            message: {
                hausAgentId: 'tiny',
                content: 'Done.',
                id: 'message-2',
                sender: 'Tiny',
                senderType: 'agent',
                sourceSessionId: null,
                sourceSessionKey: 'agent:tiny:session-1',
                timestamp: '2026-03-31T15:00:01.000Z',
            },
        },
    ];
    const markup = renderTranscript(rows);

    assert.match(markup, /Done\./);
    assert.doesNotMatch(markup, /Worked/);
    assert.doesNotMatch(markup, /Agent idle/);
    assert.doesNotMatch(markup, /aria-expanded="true"/);
    assert.doesNotMatch(markup, /command -v gog/);
});
