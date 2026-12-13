import assert from 'node:assert/strict';
import test from 'node:test';
import { type ChatRow, renderTranscript, widgetRow } from './chat-transcript.fixture.tsx';

test('ChatTranscript labels recovered tool failures without making the final reply look failed', () => {
    const rows: ChatRow[] = [
        {
            actor: { id: 'tiny', kind: 'agent' },
            completedAt: '2026-03-31T15:00:01.000Z',
            connectsToNext: true,
            connectsToPrevious: false,
            id: 'tool-failed-read',
            isFirstInGroup: true,
            kind: 'tool',
            sessionKey: 'agent:tiny:session-1',
            spawnedRelationships: [],
            startedAt: '2026-03-31T15:00:00.000Z',
            toolCall: {
                callId: 'call-failed-read',
                facts: [{ label: 'Error', tone: 'danger', value: 'HTTP 400' }],
                label: 'read · bad-upload.png',
                name: 'read_file',
                status: 'error',
                summaryParts: ['bad-upload.png'],
            },
        },
        {
            actor: { id: 'tiny', kind: 'agent' },
            completedAt: '2026-03-31T15:00:02.000Z',
            connectsToNext: true,
            connectsToPrevious: true,
            id: 'tool-success-write',
            isFirstInGroup: false,
            kind: 'tool',
            sessionKey: 'agent:tiny:session-1',
            spawnedRelationships: [],
            startedAt: '2026-03-31T15:00:01.000Z',
            toolCall: {
                callId: 'call-success-write',
                facts: [],
                label: 'write · Memory/Notes.md',
                name: 'write_file',
                status: 'ok',
                summaryParts: ['Memory/Notes.md'],
            },
        },
        {
            actor: { id: 'tiny', kind: 'agent' },
            connectsToNext: false,
            connectsToPrevious: true,
            id: 'message-recovered',
            isFirstInGroup: false,
            kind: 'message',
            message: {
                hausAgentId: 'tiny',
                content: 'Done.',
                id: 'message-recovered',
                sender: 'Tiny',
                senderType: 'agent',
                sourceSessionId: null,
                sourceSessionKey: 'agent:tiny:session-1',
                timestamp: '2026-03-31T15:00:03.000Z',
            },
        },
    ];
    const markup = renderTranscript(rows);

    assert.match(markup, /Done\./);
    assert.doesNotMatch(markup, /Final reply failed/);
    assert.doesNotMatch(markup, /Recovered after failed file read/);
});

test('ChatTranscript replays retired catalog widgets as the fallback card', () => {
    const markup = renderTranscript([widgetRow('ui-chart')]);

    assert.match(markup, /Quarterly Revenue/);
    assert.match(markup, /Widget unavailable/);
    assert.doesNotMatch(markup, /\$15,500/);
    assert.doesNotMatch(markup, /<iframe/);
});

test('ChatTranscript renders visual widget rows in a sandboxed iframe', () => {
    const row = widgetRow('ui-visual');

    if (row.kind !== 'widget') {
        throw new Error('Expected widget row.');
    }

    const markup = renderTranscript([
        {
            ...row,
            widget: {
                ...row.widget,
                component: 'haus.widget.visual',
                fallbackText: 'Weekly sales',
                props: {
                    html: '<h1>Weekly sales</h1><svg viewBox="0 0 10 10"></svg>',
                    title: 'Weekly sales',
                },
            },
        },
    ]);

    assert.match(markup, /<iframe/);
    assert.match(
        markup,
        /sandbox="allow-forms allow-modals allow-pointer-lock allow-popups allow-scripts"/
    );
    assert.doesNotMatch(markup, /allow-same-origin/);
    assert.match(markup, /Content-Security-Policy/);
    assert.doesNotMatch(markup, /Widget unavailable/);
});

test('ChatTranscript renders durable message ```visual fences as visual cards', () => {
    const markup = renderTranscript([
        {
            actor: { id: 'tiny', kind: 'agent' },
            connectsToNext: false,
            connectsToPrevious: false,
            id: 'message-visual',
            isFirstInGroup: true,
            kind: 'message',
            message: {
                hausAgentId: 'tiny',
                content: 'Here is the chart.\n```visual Weekly sales\n<h1>Weekly sales</h1>\n```',
                id: 'message-visual',
                sender: 'Tiny',
                senderType: 'agent',
                sourceSessionId: null,
                sourceSessionKey: 'agent:tiny:session-1',
                timestamp: '2026-03-31T15:00:03.000Z',
            },
        },
    ]);

    assert.match(markup, /Here is the chart\./);
    assert.match(markup, /<iframe/);
    assert.doesNotMatch(markup, /```visual/);
    assert.doesNotMatch(markup, /allow-same-origin/);
});

test('ChatTranscript renders legacy artifact widget rows as compact page cards', () => {
    const row = widgetRow('ui-artifact');

    if (row.kind !== 'widget') {
        throw new Error('Expected widget row.');
    }

    const markup = renderTranscript([
        {
            ...row,
            widget: {
                ...row.widget,
                component: 'haus.widget.artifact',
                fallbackText: 'Fleet status',
                props: {
                    path: 'workbench/pages/fleet.html',
                    title: 'Fleet status',
                },
            },
        },
    ]);

    assert.match(markup, /item-card--message-object[^>]*>[\s\S]*Fleet status/);
    assert.match(markup, /Page · fleet\.html/);
    assert.doesNotMatch(markup, /workbench\/pages|data-testid="artifact-card"|<iframe/);
    assert.doesNotMatch(markup, /Widget unavailable/);
});

test('ChatTranscript renders fallback for invalid widgets', () => {
    const row = widgetRow('ui-invalid');

    if (row.kind !== 'widget') {
        throw new Error('Expected widget row.');
    }

    const markup = renderTranscript([
        {
            ...row,
            widget: {
                ...row.widget,
                props: { data: [] },
                validationError: 'Invalid widget payload.',
            },
        },
    ]);

    assert.match(markup, /Quarterly Revenue/);
    assert.match(markup, /Widget unavailable/);
});

test('ChatTranscript renders fallback when widget props do not match the component', () => {
    const row = widgetRow('ui-mismatched-table');

    if (row.kind !== 'widget') {
        throw new Error('Expected widget row.');
    }

    const markup = renderTranscript([
        {
            ...row,
            widget: {
                ...row.widget,
                component: 'haus.widget.table',
                fallbackText: 'Top states',
                props: {
                    data: [{ state: 'California' }],
                    series: [{ key: 'state', label: 'State' }],
                    title: 'Top states',
                    xKey: 'state',
                },
            },
        },
    ]);

    assert.match(markup, /Top states/);
    assert.match(markup, /Widget unavailable/);
    assert.doesNotMatch(markup, /California/);
});

test('ChatTranscript renders fallback for unknown widget components', () => {
    const row = widgetRow('ui-unknown');

    if (row.kind !== 'widget') {
        throw new Error('Expected widget row.');
    }

    const markup = renderTranscript([
        {
            ...row,
            widget: {
                ...row.widget,
                component: 'haus.unknown',
            },
        },
    ]);

    assert.match(markup, /Quarterly Revenue/);
    assert.match(markup, /Widget unavailable/);
});

test('ChatTranscript keeps reasoning out of the chat pane', () => {
    const rows: ChatRow[] = [
        {
            id: 'thinking-1',
            kind: 'system',
            systemKind: 'thinking',
            thinking: {
                id: 'thinking-1',
                messageId: 'response-1',
                sender: 'tiny',
                text: 'I should greet the user directly.',
                timestamp: '2026-03-31T15:00:00.000Z',
            },
            timestamp: '2026-03-31T15:00:00.000Z',
        },
    ];

    assert.doesNotMatch(renderTranscript(rows), /I should greet the user directly\./);
});
