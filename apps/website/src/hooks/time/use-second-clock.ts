import * as React from 'react';

export function useSecondClock(): number {
    return React.useSyncExternalStore(subscribe, readNow, readNow);
}

let now = Date.now();
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function readNow() {
    return now;
}

function subscribe(listener: () => void) {
    if (listeners.size === 0) {
        now = Date.now();
        schedule();
    }
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && timer !== null) {
            clearTimeout(timer);
            timer = null;
        }
    };
}

function schedule() {
    timer = setTimeout(
        () => {
            now = Date.now();
            schedule();
            for (const listener of listeners) {
                listener();
            }
        },
        1000 - (Date.now() % 1000) + 5
    );
}
