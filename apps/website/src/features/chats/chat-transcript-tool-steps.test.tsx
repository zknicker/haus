import assert from 'node:assert/strict';
import test from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { SystemStep } from './chat-transcript-system-step.tsx';
import { type ChatRow, renderTranscript } from './chat-transcript.fixture.tsx';
import { ToolStep } from './tool-steps/registry.tsx';

test('ChatTranscript keeps active thinking out of the chat pane', () => {
    const rows: ChatRow[] = [
        {
            id: 'thinking-1',
            kind: 'system',
            systemKind: 'thinking',
            thinking: {
                id: 'thinking-1',
                messageId: 'response-1',
                sender: 'tiny',
                text: '**Reviewing the request** I should inspect the workspace before using a command.',
                timestamp: '2026-03-31T15:00:00.000Z',
            },
            timestamp: '2026-03-31T15:00:00.000Z',
        },
        {
            id: 'thinking-2',
            kind: 'system',
            systemKind: 'thinking',
            thinking: {
                id: 'thinking-2',
                messageId: 'response-1',
                sender: 'tiny',
                text: '**Checking tool output** I should summarize only the command result.',
                timestamp: '2026-03-31T15:00:02.000Z',
            },
            timestamp: '2026-03-31T15:00:02.000Z',
        },
    ];
    const markup = renderTranscript(rows);

    assert.doesNotMatch(markup, /Reviewing the request/);
    assert.doesNotMatch(markup, /Checking tool output/);
});

test('SystemStep uses leading bold thinking text as the thinking step title', () => {
    const markup = renderToStaticMarkup(
        <SystemStep
            index={0}
            isLast
            row={{
                id: 'thinking-1',
                kind: 'system',
                systemKind: 'thinking',
                thinking: {
                    id: 'thinking-1',
                    messageId: 'response-1',
                    sender: 'tiny',
                    text: '**Deciding on greeting approach** It seems I can answer directly.',
                    timestamp: '2026-03-31T15:00:00.000Z',
                },
                timestamp: '2026-03-31T15:00:00.000Z',
            }}
        />
    );

    assert.match(markup, /Deciding on greeting approach/);
    assert.match(markup, /It seems I can answer directly\./);
    assert.doesNotMatch(markup, /\*\*Deciding on greeting approach\*\*/);
    assert.doesNotMatch(markup, /<svg/u);
});

test('ToolStep renders bash failures through the shell tool renderer', () => {
    const markup = renderToStaticMarkup(
        <ToolStep
            index={0}
            isLast
            row={{
                actor: { id: 'tiny', kind: 'agent' },
                completedAt: '2026-03-31T15:00:05.000Z',
                connectsToNext: false,
                connectsToPrevious: false,
                id: 'tool-timeout',
                isFirstInGroup: true,
                kind: 'tool',
                sessionKey: 'agent:tiny:session-1',
                spawnedRelationships: [],
                startedAt: '2026-03-31T15:00:00.000Z',
                toolCall: {
                    callId: null,
                    facts: [
                        {
                            label: 'Command',
                            tone: 'default',
                            value: "/bin/zsh -lc 'sleep 5'",
                        },
                        {
                            label: 'Reason',
                            tone: 'danger',
                            value: 'command timed out',
                        },
                    ],
                    label: 'bash · sleep 5',
                    name: 'bash',
                    status: 'timeout',
                    summaryParts: ["/bin/zsh -lc 'sleep 5'"],
                },
            }}
        />
    );

    assert.match(markup, /Timed out/);
    assert.doesNotMatch(markup, /command timed out/);
    assert.doesNotMatch(markup, /Status: timeout/);
    assert.doesNotMatch(markup, />Used</);
});

test('ToolStep renders completed verbs in neutral text and the whole row as the drawer trigger', () => {
    const markup = renderToStaticMarkup(
        <ToolStep
            index={0}
            isLast
            row={{
                actor: { id: 'tiny', kind: 'agent' },
                completedAt: '2026-03-31T15:00:05.000Z',
                connectsToNext: false,
                connectsToPrevious: false,
                id: 'tool-neutral',
                isFirstInGroup: true,
                kind: 'tool',
                sessionKey: 'agent:tiny:session-1',
                spawnedRelationships: [],
                startedAt: '2026-03-31T15:00:00.000Z',
                toolCall: {
                    callId: null,
                    facts: [],
                    label: 'bash · date',
                    name: 'bash',
                    status: 'ok',
                    summaryParts: ['date'],
                },
            }}
        />
    );

    assert.doesNotMatch(markup, /text-success/);
    assert.match(markup, /text-muted">Used</);
    assert.match(markup, /<button aria-label="Inspect bash · date"/);
    assert.match(markup, /cursor-default/);
    assert.doesNotMatch(markup, /cursor-pointer/);
    assert.doesNotMatch(markup, /thinking-indicator-text/);
});

test('ToolStep scopes generic failures to the failed tool target', () => {
    const markup = renderToStaticMarkup(
        <ToolStep
            index={0}
            isLast
            row={{
                actor: { id: 'tiny', kind: 'agent' },
                completedAt: '2026-03-31T15:00:05.000Z',
                connectsToNext: false,
                connectsToPrevious: false,
                id: 'tool-read-failed',
                isFirstInGroup: true,
                kind: 'tool',
                sessionKey: 'agent:tiny:session-1',
                spawnedRelationships: [],
                startedAt: '2026-03-31T15:00:00.000Z',
                toolCall: {
                    callId: null,
                    facts: [
                        {
                            label: 'Error',
                            tone: 'danger',
                            value: 'HTTP 400: Unsupported content type',
                        },
                    ],
                    label: 'read · bad-upload.png',
                    name: 'read',
                    status: 'error',
                    summaryParts: ['bad-upload.png'],
                },
            }}
        />
    );

    assert.match(markup, />Failed</);
    assert.match(markup, /read bad-upload\.png/);
    assert.doesNotMatch(markup, /Unsupported content type/);
});

test('ToolStep renders terminal rows with the command instead of the tool name', () => {
    const command = 'merchbase sales series --range 10d --bucket day --marketplace US';
    const markup = renderToStaticMarkup(
        <ToolStep
            index={0}
            isLast
            row={{
                actor: { id: 'tiny', kind: 'agent' },
                completedAt: '2026-03-31T15:00:05.000Z',
                connectsToNext: false,
                connectsToPrevious: false,
                id: 'tool-terminal',
                isFirstInGroup: true,
                kind: 'tool',
                sessionKey: 'agent:tiny:session-1',
                spawnedRelationships: [],
                startedAt: '2026-03-31T15:00:00.000Z',
                toolCall: {
                    callId: null,
                    facts: [{ label: 'Command', tone: 'default', value: command }],
                    label: 'terminal',
                    name: 'terminal',
                    status: 'ok',
                    summaryParts: [command],
                },
            }}
        />
    );

    assert.match(markup, />Used</);
    assert.match(markup, /merchbase sales series --range 10d --bucket day --marketplace US/);
    assert.doesNotMatch(markup, />terminal</);
});

test('ToolStep caps long inline tool targets', () => {
    const command =
        'merchbase sales series --range 365d --bucket day --marketplace US --format json --include-orders --debug';
    const markup = renderToStaticMarkup(
        <ToolStep
            index={0}
            isLast
            row={{
                actor: { id: 'tiny', kind: 'agent' },
                completedAt: '2026-03-31T15:00:05.000Z',
                connectsToNext: false,
                connectsToPrevious: false,
                id: 'tool-terminal-long',
                isFirstInGroup: true,
                kind: 'tool',
                sessionKey: 'agent:tiny:session-1',
                spawnedRelationships: [],
                startedAt: '2026-03-31T15:00:00.000Z',
                toolCall: {
                    callId: null,
                    facts: [{ label: 'Command', tone: 'default', value: command }],
                    label: 'terminal',
                    name: 'terminal',
                    status: 'ok',
                    summaryParts: [command],
                },
            }}
        />
    );

    assert.match(
        markup,
        /merchbase sales series --range 365d --bucket day --marketplace US --format json --include-ord/
    );
    assert.match(markup, /\.\.\./);
    assert.doesNotMatch(markup, /--debug/);
});

test('ToolStep shimmers running tool rows like the thinking indicator', () => {
    const markup = renderToStaticMarkup(
        <ToolStep
            index={0}
            isLast
            row={{
                actor: { id: 'tiny', kind: 'agent' },
                completedAt: null,
                connectsToNext: false,
                connectsToPrevious: false,
                id: 'tool-running',
                isFirstInGroup: true,
                kind: 'tool',
                sessionKey: 'agent:tiny:session-1',
                spawnedRelationships: [],
                startedAt: '2026-03-31T15:00:00.000Z',
                toolCall: {
                    callId: null,
                    facts: [],
                    label: 'bash · sleep 4',
                    name: 'bash',
                    status: 'running',
                    summaryParts: ['sleep 4'],
                },
            }}
        />
    );

    assert.match(markup, /thinking-indicator-text/);
    assert.match(markup, />Using</);
});
