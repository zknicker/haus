import type { TranscriptRow } from './chat-transcript-model.ts';

export type ChatRow = TranscriptRow;

type ToolChatRow = Extract<ChatRow, { kind: 'tool' }>;

export function withResponseId(row: ChatRow, responseId: string) {
    if (!(row.kind === 'message' || row.kind === 'tool' || row.kind === 'widget')) {
        throw new Error('Expected a message, tool, or widget row.');
    }

    return { ...row, responseId } satisfies ChatRow;
}

export function userMessage(
    id: string,
    content: string,
    connectsToPrevious: boolean,
    connectsToNext: boolean
) {
    return {
        actor: null,
        connectsToNext,
        connectsToPrevious,
        id,
        isFirstInGroup: !connectsToPrevious,
        kind: 'message',
        message: {
            actor: null,
            content,
            id,
            sender: 'You',
            senderType: 'user',
            sourceSessionId: null,
            sourceSessionKey: 'session-1',
            timestamp: '2026-05-11T16:00:00.000Z',
        },
    } satisfies ChatRow;
}

export function agentMessage(
    id: string,
    content: string,
    connectsToPrevious: boolean,
    connectsToNext: boolean
) {
    return {
        actor: { id: 'agent-1', kind: 'agent' },
        connectsToNext,
        connectsToPrevious,
        id,
        isFirstInGroup: !connectsToPrevious,
        kind: 'message',
        message: {
            hausAgentId: 'agent-1',
            content,
            id,
            sender: 'Agent',
            senderType: 'agent',
            sourceSessionId: null,
            sourceSessionKey: 'session-1',
            timestamp: '2026-05-11T16:00:02.000Z',
        },
    } satisfies ChatRow;
}

export function toolRow(
    id: string,
    connectsToPrevious: boolean,
    connectsToNext: boolean,
    actor: ToolChatRow['actor'] = { id: 'agent-1', kind: 'agent' }
) {
    return {
        actor,
        completedAt: '2026-05-11T16:00:05.000Z',
        connectsToNext,
        connectsToPrevious,
        id,
        isFirstInGroup: !connectsToPrevious,
        kind: 'tool',
        sessionKey: 'session-1',
        spawnedRelationships: [],
        startedAt: '2026-05-11T16:00:01.000Z',
        toolCall: {
            callId: 'call-1',
            facts: [],
            label: 'command -v gog',
            name: 'exec',
            status: 'running',
            summaryParts: ['command -v gog'],
        },
    } satisfies ChatRow;
}

export function widgetRow(id: string) {
    return {
        actor: { id: 'agent-1', kind: 'agent' },
        completedAt: '2026-05-11T16:00:05.000Z',
        connectsToNext: false,
        connectsToPrevious: false,
        id,
        isFirstInGroup: true,
        kind: 'widget',
        widget: {
            component: 'haus.widget.bar-chart',
            fallbackText: 'Quarterly Revenue',
            id,
            props: {
                data: [{ quarter: 'Q1', revenue: 12_000 }],
                series: [{ key: 'revenue', label: 'Revenue' }],
                title: 'Quarterly Revenue',
                xKey: 'quarter',
            },
            target: 'chat.inline',
            validationError: null,
        },
        sessionKey: 'session-1',
        startedAt: '2026-05-11T16:00:01.000Z',
    } satisfies ChatRow;
}

export function runtimeNoticeRow(id: string) {
    return {
        id,
        kind: 'system',
        runtimeNotice: {
            agentId: null,
            detail: 'd348a369-223c-42a7-8220-67c7340810c2',
            kind: 'new_session',
            sessionId: 'd348a369-223c-42a7-8220-67c7340810c2',
            text: 'New session: d348a369-223c-42a7-8220-67c7340810c2',
            title: 'Started new session',
        },
        systemKind: 'runtimeNotice',
        timestamp: '2026-05-11T16:00:01.500Z',
    } satisfies ChatRow;
}

export function turnStatusRow(id: string) {
    return {
        id,
        kind: 'system',
        responseId: 'response-1',
        systemKind: 'turnStatus',
        timestamp: '2026-05-11T16:00:02.000Z',
        turnStatus: {
            agentId: 'agent-1',
            runId: 'run-1',
            sessionKey: 'session-1',
            status: 'stopped',
            text: 'Agent response stopped.',
        },
    } satisfies ChatRow;
}

export const handoffRunId = 'run_handoff';

export const handoffSession = 'session-1';

export function handoffReply(text: string, isThinking = false) {
    return {
        agentId: 'agent-1',
        isThinking,
        runId: handoffRunId,
        sessionKey: handoffSession,
        startedAt: '2026-05-11T16:00:00.500Z',
        text,
    };
}

export function runNarrationMessage(id: string, timestamp: string) {
    return {
        actor: { id: 'agent-1', kind: 'agent' },
        connectsToNext: false,
        connectsToPrevious: false,
        id,
        isFirstInGroup: true,
        kind: 'message',
        message: {
            actor: { id: 'agent-1', kind: 'agent' },
            content: 'Tool call 1: weather check.',
            id,
            metadata: { runtime: { runId: handoffRunId, sessionKey: handoffSession } },
            sender: 'Agent',
            senderType: 'agent',
            sourceSessionId: null,
            sourceSessionKey: handoffSession,
            hausAgentId: 'agent-1',
            timestamp,
        },
    } satisfies ChatRow;
}

export function durableReplyRow() {
    return {
        actor: { id: 'agent-1', kind: 'agent' },
        connectsToNext: false,
        connectsToPrevious: false,
        id: 'message-final',
        isFirstInGroup: true,
        kind: 'message',
        message: {
            actor: { id: 'agent-1', kind: 'agent' },
            content: 'Done. Clouds check the window,',
            id: 'message-final',
            metadata: { runtime: { runId: handoffRunId, sessionKey: handoffSession } },
            sender: 'Agent',
            senderType: 'agent',
            sourceSessionId: null,
            sourceSessionKey: handoffSession,
            hausAgentId: 'agent-1',
            timestamp: '2026-05-11T16:00:11.000Z',
        },
    } satisfies ChatRow;
}

export function runThinkingRow(text: string) {
    const id = `act_${handoffRunId}_thinking_1`;

    return {
        id,
        kind: 'system',
        systemKind: 'thinking',
        thinking: {
            id,
            messageId: handoffRunId,
            sender: 'Agent',
            text,
            timestamp: '2026-05-11T16:00:10.000Z',
        },
        timestamp: '2026-05-11T16:00:10.000Z',
    } satisfies ChatRow;
}

export function withRunId(row: ChatRow, runId: string) {
    if (row.kind !== 'message') {
        throw new Error('Expected a message row.');
    }

    return { ...row, runId } satisfies ChatRow;
}
