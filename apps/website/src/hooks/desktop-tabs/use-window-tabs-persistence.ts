import * as React from 'react';
import type { DesktopTabsState } from './desktop-tabs-model.ts';
import type { DesktopTabsStore } from './desktop-tabs-store.ts';
import { browserTabStore, writeWindowTabs } from './desktop-tabs-window-store.ts';

const writeDelayMs = 250;

export function useWindowTabsPersistence(serverId: string, store: DesktopTabsStore) {
    React.useEffect(() => {
        let timer: ReturnType<typeof setTimeout> | null = null;
        let written: DesktopTabsState | null = null;
        const flush = () => {
            if (timer !== null) {
                clearTimeout(timer);
                timer = null;
            }
            const next = store.latest();
            if (next !== written) {
                written = next;
                writeWindowTabs(browserTabStore(), serverId, next);
            }
        };
        const schedule = () => {
            timer ??= setTimeout(flush, writeDelayMs);
        };
        const unsubscribe = store.subscribeLatest(schedule);
        schedule();
        window.addEventListener('pagehide', flush);
        return () => {
            unsubscribe();
            window.removeEventListener('pagehide', flush);
            flush();
        };
    }, [serverId, store]);
}
