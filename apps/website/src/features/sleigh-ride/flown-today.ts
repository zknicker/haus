import * as React from 'react';

export const sleighFlownStorageKey = 'haus.sleigh-ride.flown-on';

export const debugSleighStorageKey = 'haus.debug-sleigh';

let flownOn: string | null = readFlownOn();
const listeners = new Set<() => void>();

export function useSleighFlownOn() {
    return React.useSyncExternalStore(subscribe, getSleighFlownOn, getSleighFlownOn);
}

export function getSleighFlownOn() {
    return flownOn;
}

export function markSleighFlown(
    day: string,
    storage: Pick<Storage, 'setItem'> | null = safeLocalStorage()
) {
    if (day === flownOn) {
        return;
    }
    flownOn = day;
    try {
        storage?.setItem(sleighFlownStorageKey, day);
    } catch {
        return;
    } finally {
        notify();
    }
}

export function readDebugSleigh() {
    if (!import.meta.env.DEV) {
        return false;
    }
    try {
        return safeLocalStorage()?.getItem(debugSleighStorageKey) != null;
    } catch {
        return false;
    }
}

export function clearDebugSleigh() {
    if (!import.meta.env.DEV) {
        return;
    }
    try {
        safeLocalStorage()?.removeItem(debugSleighStorageKey);
    } catch {
        return;
    }
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    if (listeners.size === 1 && typeof window !== 'undefined') {
        flownOn = readFlownOn();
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
    if (event.key !== sleighFlownStorageKey && event.key !== null) {
        return;
    }
    const next = readFlownOn();
    if (next !== flownOn) {
        flownOn = next;
        notify();
    }
}

function notify() {
    for (const listener of listeners) {
        listener();
    }
}

function readFlownOn() {
    try {
        return safeLocalStorage()?.getItem(sleighFlownStorageKey) ?? null;
    } catch {
        return null;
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
