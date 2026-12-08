import * as React from 'react';
import { RouterProvider } from 'react-aria-components';
import { useNavigate } from 'react-router-dom';
import {
    type DesktopTabCommands,
    useOptionalDesktopTabs,
} from '../../hooks/desktop-tabs/desktop-tabs-context.ts';
import { deltaBeforeRun } from '../../hooks/desktop-tabs/desktop-tabs-history.ts';
import { resolveActiveSection } from '../../routes/app/server-route-state.ts';

export const ShellTabIdContext = React.createContext<string | null>(null);

export function SettingsRailRouter({ children }: { children: React.ReactNode }) {
    const tabs = useOptionalDesktopTabs();
    const tabId = React.use(ShellTabIdContext);
    const navigate = React.useMemo(
        () => (tabs && tabId ? settingsRailNavigate(tabs, tabId) : null),
        [tabId, tabs]
    );
    return navigate ? <RouterProvider navigate={navigate}>{children}</RouterProvider> : children;
}

export function useSettingsRailNavigate() {
    const tabs = useOptionalDesktopTabs();
    const tabId = React.use(ShellTabIdContext);
    const navigate = useNavigate();
    return tabs && tabId ? settingsRailNavigate(tabs, tabId) : (path: string) => navigate(path);
}

export function useSettingsRailTabId(): string | null {
    const tabs = useOptionalDesktopTabs();
    const tabId = React.use(ShellTabIdContext);
    return tabs ? tabId : null;
}

export function settingsRailNavigate(tabs: Pick<DesktopTabCommands, 'navigate'>, tabId: string) {
    return (path: string) => tabs.navigate(tabId, { kind: 'app', path }, 'push');
}

export function useSettingsExit(slug: string, fallback: string): (() => void) | null {
    const tabs = useOptionalDesktopTabs();
    const tabId = React.use(ShellTabIdContext);
    if (!(tabs && tabId)) {
        return null;
    }
    return () => {
        const tab = tabs.tab(tabId);
        const delta = tab
            ? deltaBeforeRun(
                  tab.history,
                  (location) =>
                      location.kind === 'app' &&
                      resolveActiveSection(location.path, slug) === 'settings'
              )
            : null;
        if (delta === null) {
            tabs.navigate(tabId, { kind: 'app', path: fallback }, 'replace');
        } else {
            tabs.go(tabId, delta);
        }
    };
}
