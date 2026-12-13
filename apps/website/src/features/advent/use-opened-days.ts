import { adventDoorCount } from '@haus/api';
import * as React from 'react';

export const openedDaysStoragePrefix = 'haus.advent-opened:';

const noDays: ReadonlySet<number> = new Set();
const snapshots = new Map<string, ReadonlySet<number>>();
const listeners = new Set<() => void>();

export function useOpenedDays(serverId: string, year: number) {
    const key = openedDaysKey(serverId, year);
    const getSnapshot = React.useCallback(() => readOpenedDays(key), [key]);
    return React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function openAdventDay(
    serverId: string,
    year: number,
    day: number,
    storage: Pick<Storage, 'getItem' | 'setItem'> | null = safeLocalStorage()
) {
    const key = openedDaysKey(serverId, year);
    const current = readOpenedDays(key, storage);
    if (current.has(day)) {
        return;
    }
    const next: ReadonlySet<number> = new Set([...current, day]);
    snapshots.set(key, next);
    try {
        storage?.setItem(key, serializeOpenedDays(next));
    } catch {
        return;
    } finally {
        notify();
    }
}

export function openedDaysKey(serverId: string, year: number) {
    return `${openedDaysStoragePrefix}${serverId}:${year}`;
}

export function parseOpenedDays(raw: string | null) {
    if (raw === null) {
        return noDays;
    }
    try {
        const value: unknown = JSON.parse(raw);
        if (!Array.isArray(value)) {
            return noDays;
        }
        return new Set(value.filter(isDoor));
    } catch {
        return noDays;
    }
}

export function serializeOpenedDays(days: ReadonlySet<number>) {
    return JSON.stringify([...days].sort((a, b) => a - b));
}

function readOpenedDays(
    key: string,
    storage: Pick<Storage, 'getItem'> | null = safeLocalStorage()
) {
    const cached = snapshots.get(key);
    if (cached) {
        return cached;
    }
    let raw: string | null = null;
    try {
        raw = storage?.getItem(key) ?? null;
    } catch {
        raw = null;
    }
    const days = parseOpenedDays(raw);
    snapshots.set(key, days);
    return days;
}

function isDoor(value: unknown): value is number {
    return Number.isInteger(value) && Number(value) >= 1 && Number(value) <= adventDoorCount;
}

function notify() {
    for (const listener of listeners) {
        listener();
    }
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    if (listeners.size === 1 && typeof window !== 'undefined') {
        snapshots.clear();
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
    if (event.key === null || event.key.startsWith(openedDaysStoragePrefix)) {
        snapshots.clear();
        notify();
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
