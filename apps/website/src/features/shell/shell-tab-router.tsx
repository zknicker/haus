import type * as React from 'react';
import { Route, Routes } from 'react-router-dom';
import { useDesktopTabsSelector } from '../../hooks/desktop-tabs/desktop-tabs-context.ts';
import { currentEntry } from '../../hooks/desktop-tabs/desktop-tabs-model.ts';
import { focusedTabId } from '../../hooks/desktop-tabs/desktop-tabs-panes.ts';
import { serverRoute } from '../servers/server-routes.ts';
import { ShellTabIdContext } from './settings-rail-router.tsx';
import { IsolatedTabRouter } from './tab-router.tsx';
import { useDesktopShell, useTabNavigator } from './use-tab-navigator.ts';

export function ShellTabRouter({ children }: { children: React.ReactNode }) {
    const { server } = useDesktopShell();
    const tabId = useDesktopTabsSelector(focusedTabId);
    const entry = useDesktopTabsSelector((state) => {
        const tab = tabId ? state.tabs[tabId] : undefined;
        return tab ? currentEntry(tab) : null;
    });
    const path = entry?.location.kind === 'app' ? entry.location.path : serverRoute(server.slug);
    const navigator = useTabNavigator(tabId ?? '', 'shell');
    return (
        <IsolatedTabRouter entryKey={entry?.key ?? 'shell'} location={path} navigator={navigator}>
            <ShellTabIdContext value={tabId}>
                <Routes>
                    <Route element={children} path="s/:slug/*" />
                </Routes>
            </ShellTabIdContext>
        </IsolatedTabRouter>
    );
}
