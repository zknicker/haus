import * as React from 'react';
import { useInFocusedPane } from '../desktop-panes/use-focused-pane.ts';
import { useViewShown, useViewShownChange } from '../desktop-panes/view-shown.ts';
import type { ChatMessageJumpTarget } from './use-chat-message-navigation.ts';

const pending = new Map<string, ChatMessageJumpTarget>();
const listeners = new Set<() => void>();

export function requestMessageReveal(chatId: string, target: ChatMessageJumpTarget) {
    pending.set(chatId, target);
    emitChange();
}

export function usePendingMessageReveal({
    chatId,
    ready,
    reveal,
}: {
    chatId: string;
    ready: boolean;
    reveal: (target: ChatMessageJumpTarget) => void;
}) {
    const target = React.useSyncExternalStore(
        subscribe,
        () => pending.get(chatId) ?? null,
        () => null
    );
    const viewShown = useViewShown();
    const inFocusedPane = useInFocusedPane();
    const [revealCount, setRevealCount] = React.useState(0);
    useViewShownChange((shown) => {
        if (shown && pending.has(chatId)) {
            setRevealCount((count) => count + 1);
        }
    });
    React.useEffect(() => {
        if (!(ready && target && viewShown.isShown() && revealCount >= 0)) {
            return;
        }
        const frame = window.requestAnimationFrame(() => {
            if (!inFocusedPane()) {
                return;
            }
            const taken = takeMessageReveal(chatId);
            if (taken) {
                reveal(taken);
            }
        });
        return () => window.cancelAnimationFrame(frame);
    }, [chatId, inFocusedPane, ready, reveal, revealCount, target, viewShown]);
}

export function takeMessageReveal(chatId: string) {
    const target = pending.get(chatId) ?? null;
    if (target) {
        pending.delete(chatId);
        emitChange();
    }
    return target;
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

function emitChange() {
    for (const listener of listeners) {
        listener();
    }
}
