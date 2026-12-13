import * as React from 'react';
import {
    type RooflineSnow,
    readStoredRooflineSnow,
    rooflineSnowStorageKey,
    writeStoredRooflineSnow,
} from '../../lib/roofline-snow.ts';

let rooflineSnow: RooflineSnow = readStoredRooflineSnow(safeLocalStorage());
const listeners = new Set<() => void>();

export function useRooflineSnow() {
    return React.useSyncExternalStore(subscribe, getRooflineSnow, getRooflineSnow);
}

export function getRooflineSnow() {
    return rooflineSnow;
}

export function selectRooflineSnow(
    next: RooflineSnow,
    storage: Pick<Storage, 'setItem'> | null = safeLocalStorage()
) {
    if (next === rooflineSnow) {
        return;
    }
    rooflineSnow = next;
    writeStoredRooflineSnow(storage, next);
    for (const listener of listeners) {
        listener();
    }
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    if (listeners.size === 1 && typeof window !== 'undefined') {
        rooflineSnow = readStoredRooflineSnow(safeLocalStorage());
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
    if (event.key === rooflineSnowStorageKey || event.key === null) {
        selectRooflineSnow(readStoredRooflineSnow(safeLocalStorage()), null);
    }
}

function safeLocalStorage() {
    try {
        return (
            typeof window === 'undefined' ? null : window.localStorage
        ) satisfies Storage | null;
    } catch {
        return null;
    }
}
