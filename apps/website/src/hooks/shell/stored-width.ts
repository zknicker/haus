import * as React from 'react';

export interface WidthLimits {
    default: number;
    max: number;
    min: number;
}

export type StoredWidth = ReturnType<typeof createStoredWidth>;

export function createStoredWidth(storageKey: string, limits: WidthLimits) {
    const clamp = (width: number) => Math.min(limits.max, Math.max(limits.min, Math.round(width)));
    const listeners = new Set<() => void>();
    let current = readInitial();

    function readInitial() {
        if (typeof window === 'undefined') {
            return limits.default;
        }
        const saved = Number(window.localStorage.getItem(storageKey));
        return Number.isFinite(saved) && saved > 0 ? clamp(saved) : limits.default;
    }
    function set(next: number) {
        current = clamp(next);
        for (const listener of listeners) {
            listener();
        }
    }
    return {
        limits,
        persist: (next: number) => {
            set(next);
            window.localStorage.setItem(storageKey, String(current));
        },
        read: () => current,
        set,
        subscribe: (listener: () => void) => {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
    };
}

export function useStoredWidth(store: StoredWidth) {
    return React.useSyncExternalStore(store.subscribe, store.read, () => store.limits.default);
}
