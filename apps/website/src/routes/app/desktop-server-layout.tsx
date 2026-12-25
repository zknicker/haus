import * as React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ConnectionNotice } from '../../features/servers/connection-notice.tsx';
import { serverSearchRoute, serverSettingsRoute } from '../../features/servers/server-routes.ts';
import { BrowserViewsProvider } from '../../features/shell/browser-views-provider.tsx';
import { DesktopPanesProvider } from '../../features/shell/desktop-panes-provider.tsx';
import { DesktopPanes } from '../../features/shell/desktop-panes.tsx';
import { ShellPaneRouter } from '../../features/shell/shell-pane-router.tsx';
import { useDesktopPaneWindow } from '../../features/shell/use-desktop-pane-window.ts';
import { type DesktopShell, DesktopShellContext } from '../../features/shell/use-pane-navigator.ts';
import { useBrowserViews } from '../../hooks/browser/browser-views-context.ts';
import { stepPageHistory } from '../../hooks/browser/page-history-step.ts';
import { useDesktopPaneCommands } from '../../hooks/desktop-panes/desktop-panes-context.ts';
import type { PageLocation } from '../../hooks/desktop-panes/panes-model.ts';
import {
    useDesktopMenuNavigation,
    useDesktopPaneHistory,
} from '../../hooks/desktop/use-desktop-menu-navigation.ts';
import type { ServerDetail } from '../../lib/haus-server.tsx';
import { windowSeedPath } from './desktop-page-paths.ts';
import { ServerShell } from './server-shell.tsx';

export function DesktopServerLayout(props: { serverError: boolean; server: ServerDetail }) {
    return <ServerWindow key={props.server.id} {...props} />;
}

function ServerWindow({ serverError, server }: { serverError: boolean; server: ServerDetail }) {
    const windowLocation = useLocation();
    const windowNavigate = useNavigate();
    const [seed] = React.useState<PageLocation | null>(() => {
        const path = windowSeedPath(windowLocation, server.slug);
        return path ? { kind: 'app', path } : null;
    });
    const shell = React.useMemo<DesktopShell>(
        () => ({
            server,
            windowNavigate: (path, options) => windowNavigate(path, options),
        }),
        [server, windowNavigate]
    );
    return (
        <DesktopPanesProvider seed={seed} serverId={server.id} slug={server.slug}>
            <BrowserViewsProvider serverId={server.id}>
                <DesktopShellContext value={shell}>
                    <DesktopWindow server={server} serverError={serverError} />
                </DesktopShellContext>
            </BrowserViewsProvider>
        </DesktopPanesProvider>
    );
}

function DesktopWindow({ serverError, server }: { serverError: boolean; server: ServerDetail }) {
    const chrome = React.useMemo(
        () => (
            <ServerShell
                main={
                    <>
                        <ConnectionNotice serverError={serverError} serverId={server.id} />
                        <DesktopPanes />
                    </>
                }
                server={server}
            />
        ),
        [serverError, server]
    );
    return (
        <>
            <DesktopWindowEffects slug={server.slug} />
            <ShellPaneRouter>{chrome}</ShellPaneRouter>
        </>
    );
}

function DesktopWindowEffects({ slug }: { slug: string }) {
    useDesktopPaneWindow(useLocation(), slug);
    useDesktopPaneMenu(slug);
    return null;
}

function useDesktopPaneMenu(slug: string) {
    const panes = useDesktopPaneCommands();
    const browser = useBrowserViews();
    const latest = React.useRef(browser);
    latest.current = browser;
    const menu = React.useMemo(
        () => ({
            openSearch: () => panes.goTo({ kind: 'app', path: serverSearchRoute(slug) }),
            openSettings: () =>
                panes.openSettings({ kind: 'app', path: serverSettingsRoute(slug) }),
        }),
        [panes, slug]
    );
    useDesktopMenuNavigation(menu);
    const followHistory = React.useCallback(
        (direction: 'back' | 'forward') =>
            stepPageHistory({
                direction,
                pane: panes.store.latest().focusedPane,
                panes,
                views: latest.current,
            }),
        [panes]
    );
    useDesktopPaneHistory(followHistory);
}
