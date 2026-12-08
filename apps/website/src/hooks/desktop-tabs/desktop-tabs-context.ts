import * as React from 'react';
import {
    type DesktopTab,
    type DesktopTabsState,
    type PaneSide,
    shownTabIds,
    type TabBundle,
    type TabLocation,
    type TabPageState,
} from './desktop-tabs-model.ts';
import { mountedTabIds } from './desktop-tabs-mounted.ts';
import type { SelectionGesture } from './desktop-tabs-selection.ts';
import type { DesktopTabsStore } from './desktop-tabs-store.ts';

export interface DesktopTabCommands {
    adopt: (bundle: TabBundle, to: { index: number; pane: PaneSide }) => void;
    close: (tabIds?: readonly string[]) => void;
    duplicate: (tabIds: readonly string[]) => void;
    extendSelection: (tabId: string, gesture: SelectionGesture) => void;
    focusPane: (pane: PaneSide) => void;
    go: (tabId: string, delta: number) => void;
    goTo: (location: TabLocation) => void;
    move: (tabIds: readonly string[], to: { index: number; pane: PaneSide }) => void;
    moveToNewWindow: (tabIds: readonly string[]) => void;
    navigate: (tabId: string, location: TabLocation, mode: 'push' | 'replace') => void;
    open: (fromTabId: string | null, location: TabLocation) => void;
    openAfter: (tabId: string, location: TabLocation) => void;
    openNewTab: (location: TabLocation) => void;
    openSettings: (location: TabLocation) => void;
    openTab: (
        fromTabId: string | null,
        location: TabLocation,
        options: { background: boolean }
    ) => void;
    release: (tabIds: readonly string[]) => void;
    reopenClosed: () => void;
    savePageState: (tabId: string, pageState: TabPageState) => void;
    select: (tabId: string) => void;
    selectInFocusedPane: (target: { index: number } | { step: 1 | -1 }) => void;
    serverId: string;
    readonly store: DesktopTabsStore;
    tab: (tabId: string) => DesktopTab | null;
}

export interface DesktopTabsApi extends DesktopTabCommands {
    mountedTabIds: readonly string[];
    shownTabIds: readonly string[];
    state: DesktopTabsState;
}

export const DesktopTabsContext = React.createContext<DesktopTabCommands | null>(null);

export function useDesktopTabCommands(): DesktopTabCommands {
    const commands = React.use(DesktopTabsContext);
    if (!commands) {
        throw new Error('Desktop tabs need the desktop tabs provider.');
    }
    return commands;
}

export function useOptionalDesktopTabs(): DesktopTabCommands | null {
    return React.use(DesktopTabsContext);
}

export function useDesktopTabsSelector<T>(select: (state: DesktopTabsState) => T): T {
    return useOptionalDesktopTabsSelector(useDesktopTabCommands(), select) as T;
}

export function useOptionalDesktopTabsSelector<T>(
    commands: DesktopTabCommands | null,
    select: (state: DesktopTabsState) => T
): T | null {
    const store = commands?.store;
    const read = () => (store ? select(store.snapshot()) : null);
    return React.useSyncExternalStore(store?.subscribe ?? noSubscription, read, read);
}

export function useDesktopTabs(): DesktopTabsApi {
    const commands = useDesktopTabCommands();
    const { store } = commands;
    const state = React.useSyncExternalStore(store.subscribe, store.snapshot, store.snapshot);
    return React.useMemo(() => {
        const shown = shownTabIds(state);
        return {
            ...commands,
            mountedTabIds: mountedTabIds(state, shown),
            shownTabIds: shown,
            state,
            tab: (tabId: string) => state.tabs[tabId] ?? null,
        };
    }, [commands, state]);
}

const noSubscription = () => () => undefined;
