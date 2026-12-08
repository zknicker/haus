import * as React from 'react';
import { useOptionalDesktopTabs } from '../desktop-tabs/desktop-tabs-context.ts';
import { paneOfTab } from '../desktop-tabs/desktop-tabs-model.ts';
import { useTabId } from '../desktop-tabs/tab-presence.ts';
import { useViewShown, useViewShownChange } from '../desktop-tabs/view-shown.ts';
import type { ChatMessageJumpTarget } from './use-chat-message-navigation.ts';

const pending = new Map<string, ChatMessageJumpTarget>();
const listeners = new Set<() => void>();

/**
 * Asks a Chat's transcript to scroll to and flash one message the next time
 * it shows: "Started by" in the Task panel, or another surface outside the Chat,
 * requests the reveal, then navigates. A later request replaces an unserved one.
 */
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

/** Serves the Chat's pending reveal once its transcript has loaded, through `reveal`. */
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
    // A chat view kept mounted while hidden (`KeptChatViews`) leaves the
    // reveal for a shown view of the Chat, or for its own reveal.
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
        // After the transcript's own first-paint scroll, which would otherwise win.
        // Taken inside the frame: taking it re-renders, and that cleanup would cancel the frame.
        const frame = window.requestAnimationFrame(() => {
            // Desktop: the reveal belongs to the tab "View in chat" opened, which takes
            // focus (ADR 0039), not to a copy of the Chat already shown in the other pane.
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

/** Whether this view's tab is in the focused pane, read when called; always true on the web. */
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

/** Removes and returns the Chat's pending reveal; exported for tests. */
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
