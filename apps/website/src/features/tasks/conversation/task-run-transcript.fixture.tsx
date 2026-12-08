import type * as React from 'react';
import { MemoryRouter } from 'react-router-dom';
import {
    MessageScroller,
    MessageScrollerProvider,
    MessageScrollerViewport,
} from '../../../components/chats/message-scroller.tsx';
import { DevModeProvider } from '../../../components/dev-mode-provider.tsx';
import { renderWithTrpc } from '../../../test-support/trpc-test-provider.tsx';
import type { TranscriptRow } from '../../chats/chat-transcript-model.ts';
import type { TranscriptRenderContextValue } from '../../chats/chat-transcript-render-context.tsx';

export function transcriptContext() {
    const value: TranscriptRenderContextValue = {
        canRequestMention: false,
        conversationLayout: { showAgentIdentity: true, showHumanIdentity: true },
        defaultOpenWorkGroups: false,
        flashMessageId: null,
        hiddenCount: 0,
        repliedRunIds: new Set(),
        resolveActorProfile: (actor) =>
            actor?.kind === 'agent'
                ? {
                      availability: { kind: 'none' },
                      avatarUrl: null,
                      color: null,
                      deleted: false,
                      id: actor.id,
                      isSelf: false,
                      kind: 'agent',
                      name: 'Task',
                  }
                : null,
    };
    return value;
}

export function messageRow(
    id: string,
    kind: 'agent' | 'participant',
    content: string,
    timestamp: string,
    runId: string | null = null
) {
    const actorId = kind === 'agent' ? 'agt_task' : 'usr_ada';
    const row: TranscriptRow = {
        actor: { id: actorId, kind },
        connectsToNext: false,
        connectsToPrevious: false,
        id,
        isFirstInGroup: true,
        kind: 'message',
        message: {
            content,
            hausAgentId: kind === 'agent' ? actorId : undefined,
            id,
            sender: kind === 'agent' ? 'Task' : 'Ada',
            senderType: kind === 'agent' ? 'agent' : 'user',
            sourceSessionId: null,
            sourceSessionKey: `hosted:${actorId}`,
            timestamp,
        },
        runId,
    };
    return row;
}

export function renderTranscript(node: React.ReactNode) {
    return renderWithTrpc(
        <MemoryRouter>
            <DevModeProvider>
                <MessageScrollerProvider>
                    <MessageScroller>
                        <MessageScrollerViewport>{node}</MessageScrollerViewport>
                    </MessageScroller>
                </MessageScrollerProvider>
            </DevModeProvider>
        </MemoryRouter>
    );
}
