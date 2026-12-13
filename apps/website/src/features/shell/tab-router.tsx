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
import type { DesktopTabsApi } from '../../hooks/desktop-tabs/desktop-tabs-context.ts';
import type { TabLocation } from '../../hooks/desktop-tabs/desktop-tabs-model.ts';
import {
    readTabIntent,
    readTabStay,
    resolveTabNavigation,
    type TabNavigationPolicy,
} from '../../hooks/desktop-tabs/tab-navigation.ts';
import type { OpenGesture } from '../../hooks/desktop-tabs/tab-open-gesture.ts';

export function IsolatedTabRouter({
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

export function createTabNavigator(input: {
    current: () => TabLocation;
    gesture: () => OpenGesture;
    policy: TabNavigationPolicy;
    serverPath: string;
    tabId: string;
    tabs: Pick<DesktopTabsApi, 'go' | 'goTo' | 'navigate' | 'open' | 'openTab'>;
    windowNavigate: (path: string, options: { replace: boolean }) => void;
}) {
    const route = (to: To, state: unknown, mode: 'push' | 'replace') => {
        const path = typeof to === 'string' ? to : createPath(to);
        if (!(path === input.serverPath || path.startsWith(`${input.serverPath}/`))) {
            input.windowNavigate(path, { replace: mode === 'replace' });
            return;
        }
        const location: TabLocation = { kind: 'app', path };
        const outcome = resolveTabNavigation({
            from: input.current(),
            gesture: readTabIntent(state) ?? input.gesture(),
            mode,
            policy: input.policy,
            stay: readTabStay(state),
            to: location,
        });
        const source = input.policy === 'page' ? input.tabId : null;
        switch (outcome.kind) {
            case 'navigate':
                input.tabs.navigate(input.tabId, location, outcome.mode);
                return;
            case 'goTo':
                input.tabs.goTo(location);
                return;
            case 'open':
                input.tabs.open(source, location);
                return;
            case 'openTab':
                input.tabs.openTab(source, location, { background: outcome.background });
                return;
        }
    };
    const navigator: Navigator = {
        createHref: (to) => `#${typeof to === 'string' ? to : createPath(to)}`,
        go: (delta) => input.tabs.go(input.tabId, delta),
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
