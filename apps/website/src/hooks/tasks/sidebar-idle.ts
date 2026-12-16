import type { TaskListItem } from '@haus/api';
import * as React from 'react';

const key = 'haus.tasks.hideIdleDays';
export const idleOptions = ['1', '3', '7', '14', '30', 'off'] as const;
const listeners = new Set<() => void>();

export function useIdleDays() {
    return React.useSyncExternalStore(subscribe, readDays, defaultDays);
}

export function setIdleDays(value: unknown) {
    const days = idleOptions.find((option) => option === value);
    if (days) {
        window.localStorage.setItem(key, days);
        for (const listener of listeners) {
            listener();
        }
    }
}

export function keepInSidebar(
    task: Pick<
        TaskListItem,
        'activity' | 'lastActivityAt' | 'createdAt' | 'pullStatuses' | 'chatId'
    >,
    cutoff: number,
    protectedChats: ReadonlySet<string>
) {
    return (
        task.activity !== 'idle' ||
        (task.pullStatuses?.length ?? 0) > 0 ||
        protectedChats.has(task.chatId ?? '') ||
        Date.parse(task.lastActivityAt ?? task.createdAt) >= cutoff
    );
}

function defaultDays() {
    return '3' as const;
}

function readDays() {
    const value = window.localStorage.getItem(key);
    return idleOptions.find((option) => option === value) ?? defaultDays();
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    window.addEventListener('storage', listener);
    return () => {
        listeners.delete(listener);
        window.removeEventListener('storage', listener);
    };
}
