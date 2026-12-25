import type * as React from 'react';
import { Route, Routes } from 'react-router-dom';
import { useDesktopPanesSelector } from '../../hooks/desktop-panes/desktop-panes-context.ts';
import { currentEntry } from '../../hooks/desktop-panes/page-history.ts';
import type { DesktopPanesState } from '../../hooks/desktop-panes/panes-model.ts';
import { serverRoute } from '../servers/server-routes.ts';
import { IsolatedPaneRouter } from './pane-router.tsx';
import { useDesktopShell, usePaneNavigator } from './use-pane-navigator.ts';

export function ShellPaneRouter({ children }: { children: React.ReactNode }) {
    const { server } = useDesktopShell();
    const entry = useDesktopPanesSelector(primaryEntry);
    const path = entry.location.kind === 'app' ? entry.location.path : serverRoute(server.slug);
    const navigator = usePaneNavigator('primary', 'shell');
    return (
        <IsolatedPaneRouter entryKey={entry.key} location={path} navigator={navigator}>
            <Routes>
                <Route element={children} path="s/:slug/*" />
            </Routes>
        </IsolatedPaneRouter>
    );
}

function primaryEntry(state: DesktopPanesState) {
    return currentEntry(state.primary);
}
