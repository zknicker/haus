import * as React from 'react';

export const sleighFlownStorageKey = 'haus.sleigh-ride.flown-on';

export const debugSleighStorageKey = 'haus.debug-sleigh';

let flownOn: string | null = readFlownOn();
const listeners = new Set<() => void>();

export function useSleighFlownOn(): string | null {
    return React.useSyncExternalStore(subscribe, getSleighFlownOn, getSleighFlownOn);
}

export function getSleighFlownOn(): string | null {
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
    } catch {}
    notify();
}

export function readDebugSleigh(): boolean {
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
    } catch {}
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

function readFlownOn(): string | null {
    try {
        return safeLocalStorage()?.getItem(sleighFlownStorageKey) ?? null;
    } catch {
        return null;
    }
}

function safeLocalStorage(): Storage | null {
    try {
        return typeof window === 'undefined' ? null : window.localStorage;
    } catch {
        return null;
    }
}
