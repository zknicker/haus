import * as React from 'react';
import { useOptionalDesktopTabs } from '../desktop-tabs/desktop-tabs-context.ts';
import { paneOfTab } from '../desktop-tabs/desktop-tabs-model.ts';
import { useTabId } from '../desktop-tabs/tab-presence.ts';
import { useViewShown, useViewShownChange } from '../desktop-tabs/view-shown.ts';
import type { ChatMessageJumpTarget } from './use-chat-message-navigation.ts';

const pending = new Map<string, ChatMessageJumpTarget>();
const listeners = new Set<() => void>();

export function requestMessageReveal(chatId: string, target: ChatMessageJumpTarget) {
    pending.set(chatId, target);
    emitChange();
}

export function useHasPendingMessageReveal(chatId: string) {
    return React.useSyncExternalStore(
        subscribe,
        () => pending.has(chatId),
        () => false
    );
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

function useInFocusedPane(): () => boolean {
    const tabs = useOptionalDesktopTabs();
    const tabId = useTabId();
    return React.useCallback(() => {
        if (!(tabs && tabId)) {
            return true;
        }
        const state = tabs.store.latest();
        return paneOfTab(state, tabId) === state.focusedPane;
    }, [tabId, tabs]);
}

export function takeMessageReveal(chatId: string): ChatMessageJumpTarget | null {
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
