import * as React from 'react';
import {
    useMessageScroller,
    useMessageScrollerScrollable,
} from '../../components/chats/message-scroller.tsx';
import { useViewShown, useViewShownChange } from '../../hooks/desktop-tabs/view-shown.ts';

export type ChatScrollPosition =
    | { atEnd: true }
    | { atEnd: false; messageId: string; offset: number };

const scrollEndTolerance = 8;
const rememberedChatScrollPositions = new Map<string, ChatScrollPosition>();

export function getRememberedChatScrollPosition(chatId: string): ChatScrollPosition | undefined {
    return rememberedChatScrollPositions.get(chatId);
}

export function ChatScrollPositionMemory({
    chatId,
    enabled,
    viewportRef,
}: {
    chatId: string;
    enabled: boolean;
    viewportRef: React.RefObject<HTMLDivElement | null>;
}) {
    const scroller = useMessageScroller();
    const scrollable = useMessageScrollerScrollable();
    const viewShown = useViewShown();
    const latestRef = React.useRef<ChatScrollPosition | null>(null);
    useViewShownChange((shown) => {
        if (!shown && latestRef.current) {
            rememberedChatScrollPositions.set(chatId, latestRef.current);
        }
    });
    const backgroundAtEndRef = React.useRef<boolean | null>(null);

    React.useLayoutEffect(() => {
        if (!enabled) {
            return;
        }
        const position = rememberedChatScrollPositions.get(chatId);
        if (position?.atEnd === false) {
            const restored = scroller.scrollToMessage(position.messageId, {
                align: 'start',
                behavior: 'auto',
                scrollMargin: position.offset,
            });
            if (!restored) {
                scroller.scrollToEnd({ behavior: 'auto' });
            }
        }
        const viewport = viewportRef.current;
        latestRef.current = null;
        let frame: number | null = null;
        const onScroll = () => {
            frame ??= window.requestAnimationFrame(() => {
                frame = null;
                latestRef.current = readChatScrollPosition(viewport) ?? latestRef.current;
            });
        };
        viewport?.addEventListener('scroll', onScroll, { passive: true });
        return () => {
            viewport?.removeEventListener('scroll', onScroll);
            if (frame !== null) {
                window.cancelAnimationFrame(frame);
            }
            if (latestRef.current) {
                rememberedChatScrollPositions.set(chatId, latestRef.current);
            }
        };
    }, [chatId, enabled, scroller, viewportRef]);

    React.useEffect(() => {
        if (!enabled) {
            return;
        }
        const suspend = () => {
            if (viewShown.isShown()) {
                backgroundAtEndRef.current ??= !scrollable.end;
            }
        };
        const resume = () => {
            if (document.visibilityState === 'hidden') {
                return;
            }
            const atEnd = backgroundAtEndRef.current;
            backgroundAtEndRef.current = null;
            if (atEnd && viewShown.isShown()) {
                scroller.scrollToEnd({ behavior: 'instant' });
            }
        };
        const visibilityChanged = () => {
            if (document.visibilityState === 'hidden') {
                suspend();
            } else {
                resume();
            }
        };
        window.addEventListener('blur', suspend);
        window.addEventListener('focus', resume);
        document.addEventListener('visibilitychange', visibilityChanged);
        return () => {
            window.removeEventListener('blur', suspend);
            window.removeEventListener('focus', resume);
            document.removeEventListener('visibilitychange', visibilityChanged);
        };
    }, [enabled, scrollable.end, scroller, viewShown]);

    return null;
}

export function readChatScrollPosition(viewport: HTMLElement | null): ChatScrollPosition | null {
    if (!viewport?.isConnected || viewport.clientHeight === 0) {
        return null;
    }
    const distanceFromEnd = viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop;
    if (distanceFromEnd <= scrollEndTolerance) {
        return { atEnd: true };
    }
    const top = viewport.getBoundingClientRect().top;
    for (const row of viewport.querySelectorAll<HTMLElement>(
        '[data-slot="message-scroller-item"][data-message-id]'
    )) {
        const rect = row.getBoundingClientRect();
        const messageId = row.dataset.messageId;
        if (messageId && rect.bottom > top) {
            return { atEnd: false, messageId, offset: rect.top - top };
        }
    }
    return null;
}
