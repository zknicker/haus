import * as React from 'react';
import {
    createPath,
    type Navigator,
    parsePath,
    Router,
    type To,
    UNSAFE_DataRouterContext,
    UNSAFE_DataRouterStateContext,
    UNSAFE_LocationContext,
    UNSAFE_NavigationContext,
    UNSAFE_RouteContext,
} from 'react-router-dom';
import type { DesktopPaneCommands } from '../../hooks/desktop-panes/desktop-panes-context.ts';
import type { OpenGesture } from '../../hooks/desktop-panes/open-gesture.ts';
import {
    type PaneNavigationPolicy,
    readOpenIntent,
    resolvePaneNavigation,
} from '../../hooks/desktop-panes/pane-navigation.ts';
import type { PageLocation, PaneSide } from '../../hooks/desktop-panes/panes-model.ts';

export function IsolatedPaneRouter({
    children,
    entryKey,
    location,
    navigator,
}: {
    children: React.ReactNode;
    entryKey: string;
    location: string;
    navigator: Navigator;
}) {
    const routerLocation = React.useMemo(
        () => ({ ...parsePath(location), key: entryKey, state: null }),
        [entryKey, location]
    );
    return (
        <UNSAFE_DataRouterContext.Provider value={null}>
            <UNSAFE_DataRouterStateContext.Provider value={null}>
                <UNSAFE_NavigationContext.Provider value={detachedNavigation}>
                    <UNSAFE_LocationContext.Provider value={detachedLocation}>
                        <UNSAFE_RouteContext.Provider value={detachedRoute}>
                            <Router location={routerLocation} navigator={navigator}>
                                {children}
                            </Router>
                        </UNSAFE_RouteContext.Provider>
                    </UNSAFE_LocationContext.Provider>
                </UNSAFE_NavigationContext.Provider>
            </UNSAFE_DataRouterStateContext.Provider>
        </UNSAFE_DataRouterContext.Provider>
    );
}

export function createPaneNavigator(input: {
    current: () => PageLocation;
    gesture: () => OpenGesture;
    pane: PaneSide;
    panes: Pick<
        DesktopPaneCommands,
        'go' | 'goTo' | 'navigate' | 'open' | 'openInNewWindow' | 'openOnRight' | 'openSettings'
    >;
    policy: PaneNavigationPolicy;
    serverPath: string;
    windowNavigate: (path: string, options: { replace: boolean }) => void;
}) {
    const { pane, panes } = input;
    const route = (to: To, state: unknown, mode: 'push' | 'replace') => {
        const path = typeof to === 'string' ? to : createPath(to);
        if (!(path === input.serverPath || path.startsWith(`${input.serverPath}/`))) {
            input.windowNavigate(path, { replace: mode === 'replace' });
            return;
        }
        const location: PageLocation = { kind: 'app', path };
        const outcome = resolvePaneNavigation({
            from: input.current(),
            gesture: readOpenIntent(state) ?? input.gesture(),
            mode,
            policy: input.policy,
            to: location,
        });
        switch (outcome.kind) {
            case 'navigate':
                panes.navigate(pane, location, outcome.mode);
                return;
            case 'goTo':
                panes.goTo(location);
                return;
            case 'open':
                panes.open(pane, location);
                return;
            case 'openOnRight':
                panes.openOnRight(location);
                return;
            case 'openSettings':
                panes.openSettings(location);
                return;
            case 'newWindow':
                panes.openInNewWindow(path);
                return;
        }
    };
    const navigator: Navigator = {
        createHref: (to) => `#${typeof to === 'string' ? to : createPath(to)}`,
        go: (delta) => panes.go(pane, delta),
        push: (to, state) => route(to, state, 'push'),
        replace: (to, state) => route(to, state, 'replace'),
    };
    return navigator;
}

const detachedNavigation = null as unknown as React.ContextType<typeof UNSAFE_NavigationContext>;
const detachedLocation = null as unknown as React.ContextType<typeof UNSAFE_LocationContext>;
const detachedRoute: React.ContextType<typeof UNSAFE_RouteContext> = {
    isDataRoute: false,
    matches: [],
    outlet: null,
};
