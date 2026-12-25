import * as React from 'react';
import { RouterProvider } from 'react-aria-components';
import { Outlet, type RouteObject, useRoutes } from 'react-router-dom';
import {
    useDesktopPaneCommands,
    useDesktopPanesSelector,
} from '../../hooks/desktop-panes/desktop-panes-context.ts';
import { currentEntry } from '../../hooks/desktop-panes/page-history.ts';
import {
    PaneContext,
    PaneFrameContext,
    type PanePresence,
    PanePresenceContext,
} from '../../hooks/desktop-panes/pane-presence.ts';
import type { PageEntry, PaneSide } from '../../hooks/desktop-panes/panes-model.ts';
import { useStableNavigate } from '../../hooks/shell/use-stable-navigate.ts';
import { serverPageRoutes } from '../../routes/app/server-page-routes.tsx';
import { BrowserPanePage } from './browser-pane-page.tsx';
import { PaneErrorBoundary } from './pane-error-boundary.tsx';
import { IsolatedPaneRouter } from './pane-router.tsx';
import { ShellFrame, SidePaneProvider } from './shell-side-pane.tsx';
import { ShellTopbar, TopbarProvider } from './shell-topbar.tsx';
import { useDesktopShell, usePaneNavigator } from './use-pane-navigator.ts';
import { usePaneScrollMemory } from './use-pane-scroll-memory.ts';

export const DesktopPaneFrame = React.memo(function DesktopPaneFrame({ pane }: { pane: PaneSide }) {
    const { focusPane } = useDesktopPaneCommands();
    const entry = useDesktopPanesSelector((state) => {
        const history = state[pane];
        return history ? currentEntry(history) : null;
    });
    const frameId = useDesktopPanesSelector((state) => state[pane]?.frameId ?? '');
    const focusedPane = useDesktopPanesSelector((state) => state.focusedPane === pane);
    const presence = React.useMemo<PanePresence>(
        () => ({ focusedPane, shown: true }),
        [focusedPane]
    );
    const focus = React.useCallback(() => focusPane(pane), [focusPane, pane]);
    const frame = React.useRef<HTMLDivElement>(null);
    usePaneScrollMemory(frame, { entryKey: entry?.key ?? '', pane });
    if (!entry) {
        return null;
    }
    return (
        <TopbarProvider>
            <PanePresenceContext value={presence}>
                <PaneContext value={pane}>
                    <PaneFrameContext value={frameId}>
                        <div
                            className="desktop-pane"
                            data-desktop-pane={pane}
                            data-focused={focusedPane || undefined}
                            onFocusCapture={focus}
                            onPointerDownCapture={focus}
                            ref={frame}
                        >
                            <ShellTopbar />
                            <PanePage entry={entry} pane={pane} />
                        </div>
                    </PaneFrameContext>
                </PaneContext>
            </PanePresenceContext>
        </TopbarProvider>
    );
});

const PanePage = React.memo(function PanePage({
    entry,
    pane,
}: {
    entry: PageEntry;
    pane: PaneSide;
}) {
    const { location } = entry;
    return location.kind === 'browser' ? (
        <BrowserPanePage key={location.viewId} location={location} pane={pane} />
    ) : (
        <AppPanePage entryKey={entry.key} pane={pane} path={location.path} />
    );
});

const AppPanePage = React.memo(function AppPanePage({
    entryKey,
    pane,
    path,
}: {
    entryKey: string;
    pane: PaneSide;
    path: string;
}) {
    const navigator = usePaneNavigator(pane, 'page');
    return (
        <IsolatedPaneRouter entryKey={entryKey} location={path} navigator={navigator}>
            <PaneLinkRouter>
                <SidePaneProvider>
                    <ShellFrame>
                        <PaneErrorBoundary resetKey={entryKey}>
                            <PaneRoutes />
                        </PaneErrorBoundary>
                    </ShellFrame>
                </SidePaneProvider>
            </PaneLinkRouter>
        </IsolatedPaneRouter>
    );
});

function PaneLinkRouter({ children }: { children: React.ReactNode }) {
    const navigate = useStableNavigate();
    return <RouterProvider navigate={navigate}>{children}</RouterProvider>;
}

function PaneRoutes() {
    return useRoutes(paneRoutes);
}

function PaneServerOutlet() {
    const { server } = useDesktopShell();
    const context = React.useMemo(() => ({ server }), [server]);
    return <Outlet context={context} />;
}

const paneRoutes: RouteObject[] = [
    {
        path: 's/:slug',
        element: <PaneServerOutlet />,
        children: serverPageRoutes({ desktop: true }),
    },
];
