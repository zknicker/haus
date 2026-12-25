import * as React from 'react';
import type { DesktopPanesState, PageLocation, PageState, PaneSide } from './panes-model.ts';
import type { DesktopPanesStore } from './panes-store.ts';

export interface DesktopPaneCommands {
    close: (pane: PaneSide) => void;
    dropWebPage: (viewId: string) => void;
    focusPane: (pane: PaneSide) => void;
    go: (pane: PaneSide, delta: number) => void;
    goTo: (location: PageLocation) => void;
    navigate: (pane: PaneSide, location: PageLocation, mode: 'push' | 'replace') => void;
    open: (from: PaneSide | null, location: PageLocation) => void;
    openInNewWindow: (path: string) => void;
    openOnRight: (location: PageLocation) => void;
    openSettings: (location: PageLocation) => void;
    savePageState: (pane: PaneSide, entryKey: string, pageState: PageState) => void;
    serverId: string;
    readonly store: DesktopPanesStore;
}

export const DesktopPanesContext = React.createContext<DesktopPaneCommands | null>(null);

export function useDesktopPaneCommands() {
    const commands = React.use(DesktopPanesContext);
    if (!commands) {
        throw new Error('Desktop panes need the desktop panes provider.');
    }
    return commands;
}

export function useOptionalDesktopPanes() {
    return React.use(DesktopPanesContext);
}

export function useDesktopPanesSelector<T>(select: (state: DesktopPanesState) => T) {
    const { store } = useDesktopPaneCommands();
    const read = () => select(store.snapshot());
    return React.useSyncExternalStore(store.subscribe, read, read);
}

export function useDesktopPanesState() {
    return useDesktopPanesSelector(wholeState);
}

function wholeState(state: DesktopPanesState) {
    return state;
}
