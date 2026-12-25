import * as React from 'react';
import * as z from 'zod';

export function createPanelStore<State>(storageKey: string, schema: z.ZodType<State>) {
    const stored = z.record(z.string(), schema);
    const listeners = new Set<() => void>();
    let states: Readonly<Record<string, State>> = readStored();

    function readStored() {
        if (typeof window === 'undefined') {
            return {};
        }
        const raw = window.localStorage.getItem(storageKey);
        const parsed = stored.safeParse(raw === null ? {} : parseJson(raw));
        return parsed.success ? parsed.data : {};
    }
    function read(key: string) {
        return states[key];
    }
    function subscribe(listener: () => void) {
        listeners.add(listener);
        return () => {
            listeners.delete(listener);
        };
    }
    return {
        read,
        useState: (key: string) =>
            React.useSyncExternalStore(
                subscribe,
                () => read(key),
                () => undefined
            ),
        write(key: string, next: State) {
            states = { ...states, [key]: next };
            window.localStorage.setItem(storageKey, JSON.stringify(states));
            for (const listener of listeners) {
                listener();
            }
        },
    };
}

function parseJson(raw: string) {
    try {
        return JSON.parse(raw);
    } catch {
        return null;
    }
}
