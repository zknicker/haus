import * as React from 'react';
import { coverBrowserViews } from '../../lib/desktop-browser.ts';

export function beginDesktopPointerDrag(): () => void {
    const release = coverBrowserViews();
    const end = () => {
        window.removeEventListener('pointerup', end, true);
        window.removeEventListener('pointercancel', end, true);
        window.removeEventListener('blur', end);
        release();
    };
    window.addEventListener('pointerup', end, true);
    window.addEventListener('pointercancel', end, true);
    window.addEventListener('blur', end);
    return end;
}

export function usePrimaryPaneShare(): number {
    return React.useSyncExternalStore(shareStore.subscribe, shareStore.get, shareStore.get);
}

export function setPrimaryPaneShare(percent: number) {
    if (Number.isFinite(percent) && percent > 0 && percent < 100) {
        shareStore.set(percent);
    }
}

export function useDesktopPaneDivider(): HTMLElement | null {
    return React.useSyncExternalStore(dividerStore.subscribe, dividerStore.get, dividerStore.get);
}

export function setDesktopPaneDivider(element: HTMLElement | null) {
    dividerStore.set(element);
}

function createStore<T>(initial: T) {
    let value = initial;
    const listeners = new Set<() => void>();
    return {
        get: () => value,
        set(next: T) {
            if (Object.is(next, value)) {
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

const shareStore = createStore(50);
const dividerStore = createStore<HTMLElement | null>(null);
