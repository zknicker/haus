import * as React from 'react';
import {
    MessageScroller,
    MessageScrollerButton,
    MessageScrollerContent,
    MessageScrollerProvider,
    MessageScrollerViewport,
    useMessageScroller,
} from '../../components/chats/message-scroller.tsx';
import type { ScrollToMessage } from '../../hooks/servers/use-chat-message-navigation.ts';
import { ChatFooterSurface, chatFooterClearanceClassName } from './chat-footer-surface.tsx';
import { ChatScrollPositionMemory } from './chat-scroll-position-memory.tsx';
import { ChatTranscriptLoadingIndicator } from './chat-transcript-loading-indicator.tsx';
import type { TranscriptActiveReply } from './transcript-contract.ts';
import { useDisclosureScrollHold } from './use-disclosure-scroll-hold.ts';

export function ChatDetailFrame({
    activeReplies,
    chatId,
    column = 'full',
    empty,
    error,
    body,
    fetchOlderHistory,
    footer,
    hasOlderHistory = false,
    header,
    historyLoaded,
    hasTransientTimelineContent = false,
    isFetchingOlderHistory = false,
    isPending,
    rowCount,
    scrollerRef,
    renderTimelineContent,
    transcriptRef,
}: {
    activeReplies: readonly TranscriptActiveReply[];
    chatId: string;
    column?: 'full' | 'reading';
    empty: React.ReactNode;
    error?: unknown;
    body?: React.ReactNode;
    fetchOlderHistory?: () => void;
    footer: React.ReactNode;
    hasOlderHistory?: boolean;
    header?: React.ReactNode;
    historyLoaded: boolean;
    hasTransientTimelineContent?: boolean;
    isFetchingOlderHistory?: boolean;
    isPending: boolean;
    rowCount: number;
    scrollerRef?: React.RefObject<ScrollToMessage | null>;
    renderTimelineContent: (
        scrollContentRef: React.RefObject<HTMLDivElement | null>
    ) => React.ReactNode;
    transcriptRef?: React.RefObject<HTMLDivElement | null>;
}) {
    const viewportRef = React.useRef<HTMLDivElement | null>(null);
    const ownContentRef = React.useRef<HTMLDivElement | null>(null);
    const contentRef = transcriptRef ?? ownContentRef;
    const hasActiveReply = activeReplies.length > 0;
    const hasTimelineContent = chatTimelineHasContent({
        activeReplyCount: activeReplies.length,
        hasTransientTimelineContent,
        rowCount,
    });
    const isInitialTranscriptPending = isPending && !historyLoaded && !hasActiveReply;
    const holdingScroll = useDisclosureScrollHold({
        contentRef,
        enabled: hasTimelineContent && !isInitialTranscriptPending,
        viewportRef,
    });
    const handleScroll = () => {
        const viewport = viewportRef.current;

        if (!viewport || viewport.scrollTop > 160 || !hasOlderHistory || isFetchingOlderHistory) {
            return;
        }

        fetchOlderHistory?.();
    };

    return (
        <MessageScrollerProvider
            autoScroll={hasTimelineContent && !holdingScroll}
            defaultScrollPosition="end"
        >
            {scrollerRef ? <MessageScrollerJump target={scrollerRef} /> : null}
            <div className="flex min-h-0 flex-1 overflow-hidden">
                <div
                    className="chat-detail-frame relative flex min-w-0 flex-1 flex-col"
                    data-column={column}
                >
                    {header}
                    <ChatFooterSurface footer={footer}>
                        {body === undefined ? (
                            <>
                                <div className="absolute top-3 left-1/2 z-10 -translate-x-1/2">
                                    <ChatTranscriptLoadingIndicator
                                        className="shrink-0"
                                        visible={isInitialTranscriptPending}
                                    />
                                </div>
                                <MessageScroller>
                                    <MessageScrollerViewport
                                        className={`px-5 pt-4 ${chatFooterClearanceClassName}`}
                                        onScroll={handleScroll}
                                        ref={viewportRef}
                                    >
                                        {isInitialTranscriptPending ? null : error ? (
                                            <MessageScrollerContent className="w-full">
                                                <div className="text-muted px-2 py-4 text-sm">
                                                    Unable to load this chat transcript right now.
                                                </div>
                                            </MessageScrollerContent>
                                        ) : hasTimelineContent ? (
                                            renderTimelineContent(contentRef)
                                        ) : (
                                            <MessageScrollerContent className="h-full w-full">
                                                <div className="flex h-full items-center justify-center">
                                                    {empty}
                                                </div>
                                            </MessageScrollerContent>
                                        )}
                                    </MessageScrollerViewport>
                                    <ChatScrollPositionMemory
                                        chatId={chatId}
                                        enabled={hasTimelineContent && !isInitialTranscriptPending}
                                        key={chatId}
                                        viewportRef={viewportRef}
                                    />
                                    {hasTimelineContent ? (
                                        <MessageScrollerButton
                                            aria-label="Jump to latest message"
                                            className="z-10 data-[direction=end]:bottom-[calc(var(--chat-footer-height,0px)+1rem)]"
                                            data-shape="round"
                                            direction="end"
                                        />
                                    ) : null}
                                </MessageScroller>
                            </>
                        ) : (
                            <div className="flex size-full min-h-0 flex-col overflow-hidden">
                                {body}
                            </div>
                        )}
                    </ChatFooterSurface>
                </div>
            </div>
        </MessageScrollerProvider>
    );
}

function MessageScrollerJump({ target }: { target: React.RefObject<ScrollToMessage | null> }) {
    const { scrollToMessage } = useMessageScroller();
    React.useLayoutEffect(() => {
        target.current = (id) => scrollToMessage(id, { align: 'center', behavior: 'instant' });
        return () => {
            target.current = null;
        };
    }, [scrollToMessage, target]);
    return null;
}

export function chatTimelineHasContent(input: {
    activeReplyCount: number;
    hasTransientTimelineContent: boolean;
    rowCount: number;
}) {
    return input.rowCount > 0 || input.activeReplyCount > 0 || input.hasTransientTimelineContent;
}
