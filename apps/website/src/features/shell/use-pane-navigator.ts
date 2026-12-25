import * as React from 'react';
import { useDesktopPaneCommands } from '../../hooks/desktop-panes/desktop-panes-context.ts';
import { currentOpenGesture } from '../../hooks/desktop-panes/open-gesture.ts';
import type { PaneNavigationPolicy } from '../../hooks/desktop-panes/pane-navigation.ts';
import { paneLocation, type PaneSide } from '../../hooks/desktop-panes/panes-model.ts';
import type { ServerDetail } from '../../lib/haus-server.tsx';
import { serverRoute } from '../servers/server-routes.ts';
import { createPaneNavigator } from './pane-router.tsx';

export interface DesktopShell {
    server: ServerDetail;
    windowNavigate: (path: string, options: { replace: boolean }) => void;
}

export const DesktopShellContext = React.createContext<DesktopShell | null>(null);

export function useDesktopShell() {
    const shell = React.use(DesktopShellContext);
    if (!shell) {
        throw new Error('Desktop pane routers render inside the desktop Server shell.');
    }
    return shell;
}

export function usePaneNavigator(pane: PaneSide, policy: PaneNavigationPolicy) {
    const panes = useDesktopPaneCommands();
    const { server, windowNavigate } = useDesktopShell();
    const latest = React.useRef(windowNavigate);
    latest.current = windowNavigate;
    const serverPath = serverRoute(server.slug);
    return React.useMemo(
        () =>
            createPaneNavigator({
                current: () =>
                    paneLocation(panes.store.latest(), pane) ?? { kind: 'app', path: serverPath },
                gesture: currentOpenGesture,
                pane,
                panes,
                policy,
                serverPath,
                windowNavigate: (path, options) => latest.current(path, options),
            }),
        [pane, panes, policy, serverPath]
    );
}
