import * as React from 'react';
import {
    readStoredTextSize,
    stampTextSize,
    type TextSize,
    textSizeStorageKey,
    writeStoredTextSize,
} from '../../lib/text-size.ts';

let textSize: TextSize = readStoredTextSize(safeLocalStorage());
const listeners = new Set<() => void>();

export function useTextSize() {
    return React.useSyncExternalStore(subscribe, getTextSize, getTextSize);
}

export function getTextSize() {
    return textSize;
}

export function stampStoredTextSize() {
    stampTextSize(document.documentElement, textSize);
}

export function selectTextSize(
    next: TextSize,
    storage: Pick<Storage, 'setItem'> | null = safeLocalStorage()
) {
    if (next === textSize) {
        return;
    }
    textSize = next;
    writeStoredTextSize(storage, next);
    if (typeof document !== 'undefined') {
        stampTextSize(document.documentElement, next);
    }
    for (const listener of listeners) {
        listener();
    }
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    if (listeners.size === 1 && typeof window !== 'undefined') {
        window.addEventListener('storage', followOtherWindows);
    }
    return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && typeof window !== 'undefined') {
            window.removeEventListener('storage', followOtherWindows);
        }
    };
}

function followOtherWindows(event: StorageEvent) {
    if (event.key === textSizeStorageKey || event.key === null) {
        selectTextSize(readStoredTextSize(safeLocalStorage()), null);
    }
}

function safeLocalStorage() {
    try {
        return typeof window === 'undefined' ? null : window.localStorage;
    } catch {
        return null;
    }
}
