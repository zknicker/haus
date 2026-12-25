import * as React from 'react';
import { getDesktopBridge } from '../../lib/desktop-bridge.ts';
import type { DesktopPaneCommands } from './desktop-panes-context.ts';
import { goHistory } from './page-history.ts';
import {
    closePane,
    type DesktopPanesState,
    dropWebPage,
    focusPane,
    goTo,
    initialPanes,
    navigatePane,
    openOnRight,
    openPage,
    openSettings,
    type PageLocation,
    type PaneSide,
} from './panes-model.ts';
import { readWindowPanes, windowStorage, writeWindowPanes } from './panes-storage.ts';
import { createDesktopPanesStore, type DesktopPanesStore } from './panes-store.ts';

const writeDelayMs = 250;

export function useDesktopPanesController({
    home,
    seed,
    serverId,
}: {
    home: PageLocation;
    seed: PageLocation | null;
    serverId: string;
}) {
    const [store] = React.useState(() =>
        createDesktopPanesStore(
            readWindowPanes(windowStorage(), serverId) ?? initialPanes(seed ?? home, newKey())
        )
    );
    useWindowPanesPersistence(serverId, store);
    return React.useMemo(
        () =>
            createDesktopPaneCommands(store, {
                home,
                openWindow: (path) => void getDesktopBridge()?.openWindow(path),
                serverId,
            }),
        [home, serverId, store]
    );
}

export function createDesktopPaneCommands(
    store: DesktopPanesStore,
    window: { home: PageLocation; openWindow: (path: string) => void; serverId: string }
) {
    const { update } = store;
    return {
        close: (pane) => update((state) => closePane(state, pane)),
        dropWebPage: (viewId) =>
            update((state) => dropWebPage(state, viewId, window.home, newKey())),
        focusPane: (pane) => update((state) => focusPane(state, pane)),
        go: (pane, delta) => update((state) => stepPane(state, pane, delta)),
        goTo: (location) => update((state) => goTo(state, location, newKey())),
        navigate: (pane, location, mode) =>
            update((state) => navigatePane(state, pane, location, mode, newKey())),
        open: (from, location) =>
            update((state) => openPage(state, { entryKey: newKey(), from, location })),
        openInNewWindow: window.openWindow,
        openOnRight: (location) => update((state) => openOnRight(state, location, newKey())),
        openSettings: (location) => update((state) => openSettings(state, location, newKey())),
        savePageState: store.savePageState,
        serverId: window.serverId,
        store,
    } satisfies DesktopPaneCommands;
}

function stepPane(state: DesktopPanesState, pane: PaneSide, delta: number) {
    const history = state[pane];
    const stepped = history ? goHistory(history, delta) : null;
    return stepped ? { ...state, [pane]: stepped } : state;
}

function useWindowPanesPersistence(serverId: string, store: DesktopPanesStore) {
    React.useEffect(() => {
        let timer: ReturnType<typeof setTimeout> | null = null;
        let written: DesktopPanesState | null = null;
        const flush = () => {
            if (timer !== null) {
                clearTimeout(timer);
                timer = null;
            }
            const next = store.latest();
            if (next !== written) {
                written = next;
                writeWindowPanes(windowStorage(), serverId, next);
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

function newKey() {
    return crypto.randomUUID();
}
