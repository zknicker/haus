import * as React from 'react';

export interface VisibleChatSequence {
    get: () => number | undefined;
    set: (sequence: number | undefined) => void;
    subscribe: (listener: () => void) => () => void;
}

export function useVisibleChatSequenceSource(): VisibleChatSequence {
    const [source] = React.useState(createVisibleChatSequence);
    return source;
}

export function useVisibleChatSequence(source: VisibleChatSequence): number | undefined {
    return React.useSyncExternalStore(source.subscribe, source.get, source.get);
}

export function createVisibleChatSequence(): VisibleChatSequence {
    let sequence: number | undefined;
    const listeners = new Set<() => void>();
    return {
        get: () => sequence,
        set(next) {
            if (next === sequence) {
                return;
            }
            sequence = next;
            for (const listener of listeners) {
                listener();
            }
        },
        subscribe(listener) {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
    };
}
