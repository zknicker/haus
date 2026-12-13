import assert from 'node:assert/strict';
import test from 'node:test';
import {
    stoppedTurnRow,
    narrationMessageRow,
    renderTranscript,
    countMatches,
} from './chat-transcript.fixture.tsx';

test('ChatTranscript renders nothing for a new-session notice with no turn to attach to', () => {
    const markup = renderTranscript([
        {
            id: 'runtime-notice-1',
            kind: 'system',
            runtimeNotice: {
                agentId: 'tiny',
                detail: null,
                kind: 'new_session',
                sessionId: 'session-fresh',
                text: 'New session.',
                title: 'Started new session',
            },
            systemKind: 'runtimeNotice',
            timestamp: '2026-03-31T15:00:00.000Z',
        },
    ]);

    assert.doesNotMatch(markup, /Started new session/);
    assert.doesNotMatch(markup, /aria-label="Started a fresh session"/);
});

test('ChatTranscript hides a stopped turn that produced no visible content', () => {
    const markup = renderTranscript([stoppedTurnRow()]);

    assert.doesNotMatch(markup, /Agent response stopped\./);
});

test('ChatTranscript keeps the stopped note as a muted footnote under turn content', () => {
    const markup = renderTranscript([
        narrationMessageRow(
            'act_run-1_message_0',
            'I was about to check the docs.',
            Date.parse('2026-03-31T14:59:30.000Z')
        ),
        stoppedTurnRow('run-1'),
    ]);

    assert.match(markup, /I was about to check the docs\./);
    assert.match(markup, /Agent response stopped\./);
    assert.doesNotMatch(markup, /text-error-foreground/);
    assert.doesNotMatch(markup, /<button aria-label="Inspect /);
    assert.doesNotMatch(markup, /Working/);
    assert.doesNotMatch(markup, /Worked/);
});

test('ChatTranscript does not keep timing a stopped turn', () => {
    const markup = renderTranscript([
        {
            actor: { id: 'tiny', kind: 'agent' },
            completedAt: null,
            connectsToNext: true,
            connectsToPrevious: false,
            id: 'act_run-cancelled_tool_1',
            isFirstInGroup: true,
            kind: 'tool',
            sessionKey: 'agent:tiny:session-1',
            spawnedRelationships: [],
            startedAt: '2026-03-31T15:00:05.000Z',
            toolCall: {
                callId: 'call-1',
                facts: [],
                label: 'bash',
                name: 'bash',
                status: 'running',
                summaryParts: ['bash'],
            },
        },
        {
            id: 'response-cancelled:cancelled',
            kind: 'system',
            responseId: 'response-cancelled',
            systemKind: 'turnStatus',
            timestamp: '2026-03-31T15:00:10.000Z',
            turnStatus: {
                agentId: 'tiny',
                runId: 'run-cancelled',
                sessionKey: 'agent:tiny:session-1',
                status: 'stopped',
                text: 'Agent response stopped.',
            },
        },
    ]);

    assert.doesNotMatch(markup, /Agent response stopped\./);
    assert.doesNotMatch(markup, /Agent idle/);
    assert.doesNotMatch(markup, /Ran a command/);
    assert.doesNotMatch(markup, /Working for/);
});

test('ChatTranscript keeps completed agent status out of transcript after activity', () => {
    const markup = renderTranscript([
        {
            actor: { id: 'profile-1', kind: 'participant' },
            connectsToNext: false,
            connectsToPrevious: false,
            id: 'message-user',
            isFirstInGroup: true,
            kind: 'message',
            message: {
                hausAgentId: null,
                content: 'Can you try a tool call?',
                id: 'message-user',
                sender: 'You',
                senderType: 'user',
                sourceSessionId: null,
                sourceSessionKey: 'agent:tiny:session-1',
                timestamp: '2026-03-31T15:00:52.000Z',
            },
        },
        {
            actor: { id: 'tiny', kind: 'agent' },
            completedAt: '2026-03-31T15:01:00.002Z',
            connectsToNext: true,
            connectsToPrevious: false,
            id: 'tool-complete',
            isFirstInGroup: true,
            kind: 'tool',
            sessionKey: 'agent:tiny:session-1',
            spawnedRelationships: [],
            startedAt: '2026-03-31T15:01:00.000Z',
            toolCall: {
                callId: 'call-2',
                facts: [],
                label: 'date && pwd',
                name: 'bash',
                status: 'ok',
                summaryParts: ['date && pwd'],
            },
        },
        {
            actor: { id: 'tiny', kind: 'agent' },
            connectsToNext: false,
            connectsToPrevious: true,
            id: 'message-agent',
            isFirstInGroup: false,
            kind: 'message',
            message: {
                hausAgentId: 'tiny',
                content: 'Tool call worked.',
                id: 'message-agent',
                sender: 'Tiny',
                senderType: 'agent',
                sourceSessionId: null,
                sourceSessionKey: 'agent:tiny:session-1',
                timestamp: '2026-03-31T15:01:03.000Z',
            },
        },
    ]);

    assert.doesNotMatch(markup, /Worked for 3 seconds/);
    assert.doesNotMatch(markup, /Worked for 1 second/);
    assert.doesNotMatch(markup, /Agent idle/);
});

test('ChatTranscript renders a pending clarification as a read-only question row', () => {
    const markup = renderTranscript([
        {
            actor: { id: 'tiny', kind: 'agent' },
            clarification: {
                answer: null,
                choices: ['Los Angeles', 'San Francisco'],
                deadlineAt: new Date(Date.now() + 60_000).toISOString(),
                disposition: null,
                question: 'Which part of California?',
                requestId: 'clarify_1',
            },
            completedAt: null,
            connectsToNext: false,
            connectsToPrevious: false,
            id: 'act_run-clarify_clarify_1',
            isFirstInGroup: true,
            kind: 'tool',
            sessionKey: 'agent:tiny:session-1',
            spawnedRelationships: [],
            startedAt: new Date().toISOString(),
            toolCall: {
                callId: null,
                facts: [],
                label: 'Clarification',
                name: 'clarify',
                status: null,
                summaryParts: ['Which part of California?'],
            },
        },
    ]);

    assert.match(markup, /Needs an answer[\s\S]*Which part of California\?/);
    assert.doesNotMatch(markup, /Los Angeles/);
    assert.doesNotMatch(markup, /San Francisco/);
    assert.doesNotMatch(markup, />Other</);
    assert.doesNotMatch(markup, />Skip</);
    assert.doesNotMatch(markup, /Using[\s\S]*Which part of California\?/);
});

test('ChatTranscript renders free-text clarifications as read-only question rows', () => {
    const markup = renderTranscript([
        {
            actor: { id: 'tiny', kind: 'agent' },
            clarification: {
                answer: null,
                choices: [],
                deadlineAt: new Date(Date.now() + 60_000).toISOString(),
                disposition: null,
                question: 'Which city should I use?',
                requestId: 'clarify_text',
            },
            completedAt: null,
            connectsToNext: false,
            connectsToPrevious: false,
            id: 'act_run-clarify_text',
            isFirstInGroup: true,
            kind: 'tool',
            sessionKey: 'agent:tiny:session-1',
            spawnedRelationships: [],
            startedAt: new Date().toISOString(),
            toolCall: {
                callId: null,
                facts: [],
                label: 'Clarification',
                name: 'clarify',
                status: null,
                summaryParts: ['Which city should I use?'],
            },
        },
    ]);

    assert.match(markup, /Needs an answer[\s\S]*Which city should I use\?/);
    assert.equal(countMatches(markup, />Answer</g), 0);
    assert.doesNotMatch(markup, />Other</);
});
