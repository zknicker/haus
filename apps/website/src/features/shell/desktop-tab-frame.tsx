import * as React from 'react';
import { RouterProvider } from 'react-aria-components';
import { Outlet, type RouteObject, useRoutes } from 'react-router-dom';
import { useDesktopTabsSelector } from '../../hooks/desktop-tabs/desktop-tabs-context.ts';
import { currentEntry, type TabHistoryEntry } from '../../hooks/desktop-tabs/desktop-tabs-model.ts';
import {
    TabIdContext,
    type TabPresence,
    TabPresenceContext,
} from '../../hooks/desktop-tabs/tab-presence.ts';
import { useStableNavigate } from '../../hooks/shell/use-stable-navigate.ts';
import { serverPageRoutes } from '../../routes/app/server-page-routes.tsx';
import { BrowserTabPage } from './browser-tab-page.tsx';
import { usePaneFocus } from './desktop-tab-layer.tsx';
import type { TabFramePlacement } from './desktop-tab-placement.ts';
import { NewTabPage } from './new-tab-page.tsx';
import { ShellFrame, SidePaneProvider } from './shell-side-pane.tsx';
import { ShellTopbar, TopbarProvider } from './shell-topbar.tsx';
import { TabErrorBoundary } from './tab-error-boundary.tsx';
import { TabOverlays } from './tab-overlays.tsx';
import { IsolatedTabRouter } from './tab-router.tsx';
import { useDesktopShell, useTabNavigator } from './use-tab-navigator.ts';
import { useTabScrollMemory } from './use-tab-scroll-memory.ts';

export const DesktopTabFrame = React.memo(function DesktopTabFrame({
    focusedPane,
    pane,
    shown,
    tabId,
    visible,
}: TabFramePlacement & { tabId: string }) {
    const entry = useDesktopTabsSelector((state) => {
        const tab = state.tabs[tabId];
        return tab ? currentEntry(tab) : null;
    });
    const focus = usePaneFocus(pane);
    const presence = React.useMemo<TabPresence>(
        () => ({ focusedPane, pane, shown, tabId }),
        [focusedPane, pane, shown, tabId]
    );
    const frame = React.useRef<HTMLDivElement>(null);
    useTabScrollMemory(frame, { entryKey: entry?.key ?? '', shown: visible, tabId });
    if (!entry) {
        return null;
    }
    return (
        <TopbarProvider>
            <TabOverlays visible={visible}>
                <React.Activity mode={visible ? 'visible' : 'hidden'}>
                    <TabPresenceContext value={presence}>
                        <div
                            className="desktop-tab-frame"
                            data-desktop-tab-id={tabId}
                            data-frame-pane={pane}
                            onFocusCapture={focus}
                            onPointerDownCapture={focus}
                            ref={frame}
                        >
                            <TabIdContext value={tabId}>
                                <ShellTopbar />
                                <TabPage entry={entry} tabId={tabId} />
                            </TabIdContext>
                        </div>
                    </TabPresenceContext>
                </React.Activity>
            </TabOverlays>
        </TopbarProvider>
    );
});

const TabPage = React.memo(function TabPage({
    entry,
    tabId,
}: {
    entry: TabHistoryEntry;
    tabId: string;
}) {
    const { location } = entry;
    if (location.kind === 'browser') {
        return (
            <BrowserTabPage
                className="min-h-0 flex-1"
                key={location.viewId}
                location={location}
                tabId={tabId}
            />
        );
    }
    if (location.kind === 'newTab') {
        return <NewTabPage className="min-h-0 flex-1" tabId={tabId} />;
    }
    return <AppTabPage entryKey={entry.key} path={location.path} tabId={tabId} />;
});

const AppTabPage = React.memo(function AppTabPage({
    entryKey,
    path,
    tabId,
}: {
    entryKey: string;
    path: string;
    tabId: string;
}) {
    const navigator = useTabNavigator(tabId, 'page');
    return (
        <IsolatedTabRouter entryKey={entryKey} location={path} navigator={navigator}>
            <TabLinkRouter>
                <SidePaneProvider>
                    <ShellFrame>
                        <TabErrorBoundary resetKey={entryKey}>
                            <TabRoutes />
                        </TabErrorBoundary>
                    </ShellFrame>
                </SidePaneProvider>
            </TabLinkRouter>
        </IsolatedTabRouter>
    );
});

function TabLinkRouter({ children }: { children: React.ReactNode }) {
    const navigate = useStableNavigate();
    return <RouterProvider navigate={navigate}>{children}</RouterProvider>;
}

function TabRoutes() {
    return useRoutes(tabRoutes);
}

function TabServerOutlet() {
    const { server } = useDesktopShell();
    const context = React.useMemo(() => ({ server }), [server]);
    return <Outlet context={context} />;
}

const tabRoutes: RouteObject[] = [
    {
        path: 's/:slug',
        element: <TabServerOutlet />,
        children: serverPageRoutes({ desktop: true }),
    },
];
