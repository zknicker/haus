import * as React from 'react';
import {
    useMessageScroller,
    useMessageScrollerScrollable,
} from '../../components/chats/message-scroller.tsx';
import { useViewShown, useViewShownChange } from '../../hooks/desktop-panes/view-shown.ts';

export type ChatScrollPosition =
    | { atEnd: true }
    | { atEnd: false; messageId: string; offset: number; rowId: string };

const scrollEndTolerance = 8;
const scrollerRowSelector = '[data-slot="message-scroller-item"][data-message-id]';
const rememberedChatScrollPositions = new Map<string, ChatScrollPosition>();

export function getRememberedChatScrollPosition(chatId: string) {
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
        const viewport = viewportRef.current;
        const position = rememberedChatScrollPositions.get(chatId);
        const restore = () => {
            if (position?.atEnd !== false) {
                return;
            }
            const row = viewport?.querySelector<HTMLElement>(
                `${scrollerRowSelector}[data-message-id="${CSS.escape(position.rowId)}"]`
            );
            // WARNING: a row off screen has a placeholder height, so its real height would land after the scroll and move the reader.
            row?.style.setProperty('content-visibility', 'visible');
            const restored = scroller.scrollToMessage(position.rowId, {
                align: 'start',
                behavior: 'auto',
                scrollMargin: getRowScrollMargin(row, position),
            });
            if (!restored) {
                scroller.scrollToEnd({ behavior: 'auto' });
            }
        };
        restore();
        const content =
            position?.atEnd === false
                ? viewport?.querySelector('[data-slot="message-scroller-content"]')
                : null;
        const initialResize =
            content && typeof ResizeObserver !== 'undefined'
                ? new ResizeObserver(() => {
                      initialResize?.disconnect();
                      if (viewShown.isShown()) {
                          restore();
                      }
                  })
                : null;
        if (content) {
            initialResize?.observe(content);
        }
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
            initialResize?.disconnect();
            viewport?.removeEventListener('scroll', onScroll);
            if (frame !== null) {
                window.cancelAnimationFrame(frame);
            }
            if (latestRef.current) {
                rememberedChatScrollPositions.set(chatId, latestRef.current);
            }
        };
    }, [chatId, enabled, scroller, viewportRef, viewShown]);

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
            const resume = resumeChatScroll({
                atEnd: backgroundAtEndRef.current,
                shown: viewShown.isShown(),
                visibility: document.visibilityState,
            });
            backgroundAtEndRef.current = resume.atEnd;
            if (resume.scrollToEnd) {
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

export function resumeChatScroll({
    atEnd,
    shown,
    visibility,
}: {
    atEnd: boolean | null;
    shown: boolean;
    visibility: DocumentVisibilityState;
}) {
    return visibility === 'hidden'
        ? { atEnd, scrollToEnd: false }
        : { atEnd: null, scrollToEnd: Boolean(atEnd && shown) };
}

export function readChatScrollPosition(viewport: HTMLElement | null) {
    if (!viewport?.isConnected || viewport.clientHeight === 0) {
        return null;
    }
    const distanceFromEnd = viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop;
    if (distanceFromEnd <= scrollEndTolerance) {
        return { atEnd: true } satisfies ChatScrollPosition | null;
    }
    const top = viewport.getBoundingClientRect().top;
    for (const row of viewport.querySelectorAll<HTMLElement>(scrollerRowSelector)) {
        const rect = row.getBoundingClientRect();
        const rowId = row.dataset.messageId;
        if (rowId && rect.bottom > top) {
            const anchor = visibleMessageAnchor(row, top);
            return {
                atEnd: false,
                messageId: anchor?.id ?? rowId,
                offset: anchor?.offset ?? rect.top - top,
                rowId,
            } satisfies ChatScrollPosition;
        }
    }
    return null;
}

function visibleMessageAnchor(row: HTMLElement, top: number) {
    for (const message of row.querySelectorAll<HTMLElement>('[data-message-id]')) {
        const id = message.dataset.messageId;
        const rect = message.getBoundingClientRect();
        if (id && rect.bottom > top) {
            return { id, offset: rect.top - top };
        }
    }
    return null;
}

function getRowScrollMargin(
    row: HTMLElement | null | undefined,
    position: Extract<ChatScrollPosition, { atEnd: false }>
) {
    const message = row?.querySelector<HTMLElement>(
        `[data-message-id="${CSS.escape(position.messageId)}"]`
    );
    const messageOffset =
        row && message ? message.getBoundingClientRect().top - row.getBoundingClientRect().top : 0;
    return position.offset - messageOffset;
}
