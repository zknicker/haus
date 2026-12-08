import * as React from 'react';

const overrides = new Map<string, boolean>();
const listeners = new Set<() => void>();

export function usePaneVisibilityOverride(chatId: string): boolean | null {
    return React.useSyncExternalStore(
        subscribe,
        () => overrides.get(chatId) ?? null,
        () => null
    );
}

export function setPaneVisibilityOverride(chatId: string, visible: boolean) {
    overrides.set(chatId, visible);
    for (const listener of listeners) {
        listener();
    }
}

export function clearPaneVisibilityOverride(chatId: string) {
    if (!overrides.delete(chatId)) {
        return;
    }
    for (const listener of listeners) {
        listener();
    }
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}
