import * as React from 'react';
import { parsePath, useLocation } from 'react-router-dom';
import { useOptionalDesktopPanes } from './desktop-panes-context.ts';
import { usePane } from './pane-presence.ts';
import { paneLocation } from './panes-model.ts';

export function useInFocusedPane() {
    const panes = useOptionalDesktopPanes();
    const pane = usePane();
    return React.useCallback(
        () => panes === null || pane === null || panes.store.latest().focusedPane === pane,
        [pane, panes]
    );
}

export function useFocusedPathname() {
    const { pathname } = useLocation();
    const store = useOptionalDesktopPanes()?.store;
    const read = () => {
        const state = store?.snapshot();
        const location = state ? paneLocation(state, state.focusedPane) : null;
        return location?.kind === 'app'
            ? (parsePath(location.path).pathname ?? pathname)
            : pathname;
    };
    return React.useSyncExternalStore(store?.subscribe ?? subscribeToNothing, read, read);
}

function subscribeToNothing() {
    return noop;
}

function noop() {}
