import * as React from 'react';
import type { Slot } from './tab-drag-geometry.ts';

export interface TabDragView {
    draggingIds: readonly string[];
    slot: Slot;
    visiting: boolean;
}

export function createTabDragView() {
    let value: TabDragView | null = null;
    const listeners = new Set<() => void>();
    return {
        get: () => value,
        set(next: TabDragView | null) {
            if (sameView(value, next)) {
                return;
            }
            value = next;
            for (const listener of listeners) {
                listener();
            }
        },
        subscribe(listener: () => void) {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
    };
}

export type TabDragViewStore = ReturnType<typeof createTabDragView>;

export const TabDragViewContext = React.createContext<TabDragViewStore | null>(null);

export function useTabDragViewStore(): TabDragViewStore {
    const store = React.use(TabDragViewContext);
    if (!store) {
        throw new Error('The tab drag view needs TabDragViewContext.');
    }
    return store;
}

export function useTabDragView(): TabDragView | null {
    const store = useTabDragViewStore();
    return React.useSyncExternalStore(store.subscribe, store.get, store.get);
}

function sameView(a: TabDragView | null, b: TabDragView | null): boolean {
    if (a === null || b === null) {
        return a === b;
    }
    return (
        a.draggingIds.length === b.draggingIds.length &&
        a.draggingIds.every((id, index) => b.draggingIds[index] === id) &&
        a.visiting === b.visiting &&
        a.slot.row === b.slot.row &&
        a.slot.index === b.slot.index
    );
}
