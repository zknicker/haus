import * as React from 'react';

let folded: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();

export function useFoldedTasks() {
    return React.useSyncExternalStore(subscribe, readFolded, readFolded);
}

export function toggleFoldedTask(taskId: string) {
    const next = new Set(folded);
    if (!next.delete(taskId)) {
        next.add(taskId);
    }
    folded = next;
    for (const listener of listeners) {
        listener();
    }
}

function readFolded() {
    return folded;
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}
