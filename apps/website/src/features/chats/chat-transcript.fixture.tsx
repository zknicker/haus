import { MemoryRouter } from 'react-router-dom';
import {
    MessageScroller,
    MessageScrollerProvider,
    MessageScrollerViewport,
} from '../../components/chats/message-scroller.tsx';
import { DevModeProvider } from '../../components/dev-mode-provider.tsx';
import { renderWithTrpc } from '../../test-support/trpc-test-provider.tsx';
import type { TranscriptRow } from './chat-transcript-model.ts';
import type { TranscriptRenderContextValue } from './chat-transcript-render-context.tsx';
import { ChatTranscriptPresentation } from './chat-transcript.tsx';
import type { TranscriptMessageRow } from './transcript-contract.ts';

export function stoppedTurnRow(runId = 'run-cancelled') {
    return {
        id: 'response-cancelled:cancelled',
        kind: 'system',
        responseId: 'response-cancelled',
        systemKind: 'turnStatus',
        timestamp: '2026-03-31T15:00:00.000Z',
        turnStatus: {
            agentId: 'tiny',
            runId,
            sessionKey: 'agent:tiny:session-1',
            status: 'stopped',
            text: 'Agent response stopped.',
        },
    } satisfies ChatRow;
}

export function narrationMessageRow(id: string, content: string, timestampMs: number) {
    return {
        actor: { id: 'tiny', kind: 'agent' },
        connectsToNext: false,
        connectsToPrevious: false,
        id,
        isFirstInGroup: true,
        kind: 'message',
        message: {
            hausAgentId: 'tiny',
            content,
            id,
            metadata: {
                runtime: {
                    messagePhase: 'commentary',
                    runId: 'run-1',
                    sessionKey: 'agent:tiny:session-1',
                },
            },
            sender: 'tiny',
            senderType: 'agent',
            sourceSessionId: null,
            sourceSessionKey: 'agent:tiny:session-1',
            timestamp: new Date(timestampMs).toISOString(),
        },
    } satisfies ChatRow;
}

export function replyToZach() {
    const profile = { avatarUrl: null, deleted: false, description: null, displayName: 'Zach' };
    const author = { kind: 'human' as const, profile, userId: 'usr_zach' };
    const createdAt = '2026-09-03T11:50:00.000Z';
    const parent = { author, content: 'Did it land?', createdAt, id: 'msg_parent', sequence: 4 };
    return {
        parent,
        parentMessageId: 'msg_parent',
        root: parent,
        rootMessageId: 'msg_parent',
    } satisfies NonNullable<TranscriptMessageRow['message']['reply']>;
}

export function causedOverrides() {
    return {
        resolveActorProfile: () => ({
            availability: { kind: 'none' },
            avatarUrl: null,
            color: '#2563eb',
            deleted: false,
            id: 'blippy',
            isSelf: false,
            kind: 'agent',
            name: 'Blippy',
        }),
    } satisfies Partial<TranscriptRenderContextValue>;
}

export function causedRow() {
    return {
        actor: { id: 'blippy', kind: 'agent' },
        connectsToNext: false,
        connectsToPrevious: false,
        id: 'message-caused',
        isFirstInGroup: true,
        kind: 'message',
        message: {
            cause: {
                attribution: 'explicit',
                automationId: 'trg_deploy',
                description: null,
                firedAt: '2026-09-03T11:56:00.000Z',
                fireId: 'trf_12',
                kind: 'trigger',
                live: {
                    fireCount: 12,
                    instruction: null,
                    lastFiredAt: '2026-09-03T11:56:00.000Z',
                    status: 'armed',
                },
                ownerAgentId: 'blippy',
                summary: 'Webhook',
                title: 'Deploy finished',
            },
            content: 'Production is green again after 2m 41s.',
            hausAgentId: 'blippy',
            id: 'message-caused',
            sender: 'Blippy',
            senderType: 'agent',
            sourceSessionId: null,
            sourceSessionKey: 'hosted:blippy',
            timestamp: '2026-09-03T12:00:00.000Z',
        },
    } satisfies TranscriptMessageRow;
}

export type ChatRow = TranscriptRow;

export function renderTranscript(
    rows: ChatRow[],
    overrides: Partial<TranscriptRenderContextValue> = {}
) {
    const context: TranscriptRenderContextValue = {
        canRequestMention: true,
        conversationLayout: { showAgentIdentity: true, showHumanIdentity: true },
        defaultOpenWorkGroups: false,
        flashMessageId: null,
        hiddenCount: 0,
        onToggleReaction: () => undefined,
        openAgentProfile: () => undefined,
        repliedRunIds: new Set(),
        ...overrides,
    };
    return renderWithTrpc(
        <MemoryRouter>
            <DevModeProvider>
                <MessageScrollerProvider>
                    <MessageScroller>
                        <MessageScrollerViewport>
                            <ChatTranscriptPresentation renderContext={context} rows={rows} />
                        </MessageScrollerViewport>
                    </MessageScroller>
                </MessageScrollerProvider>
            </DevModeProvider>
        </MemoryRouter>
    );
}

export function widgetRow(id: string) {
    return {
        actor: { id: 'tiny', kind: 'agent' },
        completedAt: '2026-03-31T15:00:01.000Z',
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
                data: [
                    { quarter: 'Q1', revenue: 12_000 },
                    { quarter: 'Q2', revenue: 15_500 },
                ],
                series: [{ key: 'revenue', label: 'Revenue' }],
                title: 'Quarterly Revenue',
                unit: 'USD',
                xKey: 'quarter',
            },
            target: 'chat.inline',
            validationError: null,
        },
        responseId: 'rsp_ui',
        sessionKey: 'agent:tiny:session-1',
        startedAt: '2026-03-31T15:00:00.000Z',
    } satisfies ChatRow;
}

export function countMatches(value: string, pattern: RegExp) {
    return [...value.matchAll(pattern)].length;
}
