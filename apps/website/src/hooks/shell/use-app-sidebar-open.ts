import * as React from 'react';
import { getDesktopBridge } from '../../lib/desktop-bridge.ts';

const storageKey = 'haus.appSidebar.open';

let sidebarOpen = readInitialOpen();
const listeners = new Set<() => void>();

export function useAppSidebarOpen(): boolean {
    return React.useSyncExternalStore(
        subscribe,
        () => sidebarOpen,
        () => true
    );
}

export function setAppSidebarOpen(next: boolean) {
    if (next === sidebarOpen) {
        return;
    }
    sidebarOpen = next;
    try {
        window.sessionStorage.setItem(storageKey, String(next));
    } catch {}
    for (const listener of listeners) {
        listener();
    }
}

export function useDesktopSidebarToggle(): boolean {
    const open = useAppSidebarOpen();
    React.useEffect(() => {
        void getDesktopBridge()?.reportMenuState?.({ sidebarOpen: open });
    }, [open]);
    React.useEffect(
        () => getDesktopBridge()?.onSidebarToggle?.(() => setAppSidebarOpen(!sidebarOpen)),
        []
    );
    return open;
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

function readInitialOpen() {
    try {
        return (
            typeof window === 'undefined' || window.sessionStorage.getItem(storageKey) !== 'false'
        );
    } catch {
        return true;
    }
}
