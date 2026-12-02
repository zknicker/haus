import * as React from 'react';
import {
    MessageScroller,
    MessageScrollerProvider,
    MessageScrollerViewport,
} from '../../components/chats/message-scroller.tsx';
import { ChatFooterSurface, chatFooterClearanceClassName } from '../chats/chat-footer-surface.tsx';
import { ChatTranscriptMessageContent } from '../chats/chat-transcript-message.tsx';
import type { TranscriptRenderContextValue } from '../chats/chat-transcript-render-context.tsx';
import { ChatTranscriptPresentation } from '../chats/chat-transcript.tsx';
import type { TranscriptActor } from '../chats/transcript-contract.ts';
import { chatSceneRows, decisionMessageId } from './chat-scene.fixture.ts';
import { type ChatDecisionState, DecisionChatCard } from './decision-chat-card.tsx';
import { DecisionReply } from './decision-reply.tsx';
import { decisions } from './decisions.fixture.ts';
import { useDecisionCaptain } from './use-decision-captain.ts';

const decision = decisions[0];

export function DecisionChatScene({
    onStateChange,
    state,
    viewer,
}: {
    onStateChange: (state: ChatDecisionState) => void;
    state: ChatDecisionState;
    viewer: 'ada' | 'zach';
}) {
    const blippy = useDecisionCaptain('Blippy');
    const blippyId = blippy.id ?? 'blippy';
    const awaitingAnswer = state.kind === 'open' && viewer === 'zach';
    const rows = React.useMemo(
        () => chatSceneRows({ blippyAvatar: blippy.avatarUrl, blippyId, state }),
        [blippy.avatarUrl, blippyId, state]
    );
    const renderContext = React.useMemo<TranscriptRenderContextValue>(
        () => ({
            canRequestMention: false,
            conversationLayout: { showAgentIdentity: true, showHumanIdentity: true },
            defaultOpenWorkGroups: false,
            flashMessageId: null,
            hiddenCount: 0,
            onOpenInlineReply: (reference, reveal) => reveal?.(reference.id),
            renderMessageContent: (message) => (
                <>
                    <ChatTranscriptMessageContent message={message} />
                    {message.id === decisionMessageId && decision ? (
                        <div className="pt-2">
                            <DecisionChatCard
                                addressee="Zach"
                                captainAvatar={blippy.avatarUrl}
                                decision={decision}
                                isAddressee={viewer === 'zach'}
                                onAnswer={(answer) => onStateChange({ answer, kind: 'answered' })}
                                onSomethingElse={focusComposer}
                                state={state}
                            />
                        </div>
                    ) : null}
                </>
            ),
            repliedRunIds: new Set(),
            resolveActorProfile: (actor) => sceneProfile(actor, blippy, viewer),
            viewerUserId: viewer,
        }),
        [blippy, onStateChange, state, viewer]
    );
    return (
        <MessageScrollerProvider defaultScrollPosition="end">
            <div className="flex min-h-0 flex-1 overflow-hidden">
                <div className="relative flex min-w-0 flex-1 flex-col">
                    <ChatFooterSurface
                        footer={
                            <div
                                className="mx-auto w-full max-w-3xl px-5 pb-4"
                                data-scene-composer=""
                            >
                                <DecisionReply
                                    onSend={(answer) =>
                                        awaitingAnswer
                                            ? onStateChange({ answer, kind: 'answered' })
                                            : undefined
                                    }
                                    placeholder={
                                        awaitingAnswer ? 'Type your answer' : 'Message #shop'
                                    }
                                />
                            </div>
                        }
                    >
                        <MessageScroller>
                            <MessageScrollerViewport
                                className={`px-5 pt-4 ${chatFooterClearanceClassName}`}
                            >
                                <ChatTranscriptPresentation
                                    renderContext={renderContext}
                                    rows={rows}
                                />
                            </MessageScrollerViewport>
                        </MessageScroller>
                    </ChatFooterSurface>
                </div>
            </div>
        </MessageScrollerProvider>
    );
}

function focusComposer() {
    document
        .querySelector<HTMLElement>('[data-scene-composer] [data-slot="prompt-input-textarea"]')
        ?.focus();
}

function sceneProfile(
    actor: TranscriptActor,
    blippy: { avatarUrl: string | null; id: string | undefined; name: string },
    viewer: 'ada' | 'zach'
) {
    if (!actor) {
        return null;
    }
    if (actor.kind === 'agent') {
        return {
            availability: { kind: 'none' as const },
            avatarUrl: blippy.avatarUrl,
            deleted: false,
            id: actor.id,
            isSelf: false,
            kind: 'agent' as const,
            name: blippy.name,
        };
    }
    return {
        availability: { kind: 'none' as const },
        avatarUrl: null,
        deleted: false,
        id: actor.id,
        isSelf: actor.id === viewer,
        kind: 'participant' as const,
        name: actor.id === 'ada' ? 'Ada' : 'Zach',
    };
}
