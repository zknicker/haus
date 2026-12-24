import type * as React from 'react';
import { RouterProvider } from 'react-aria-components';
import { useNavigate } from 'react-router-dom';
import {
    type DesktopPaneCommands,
    useOptionalDesktopPanes,
} from '../../hooks/desktop-panes/desktop-panes-context.ts';
import { deltaBeforeRun } from '../../hooks/desktop-panes/page-history.ts';
import { resolveActiveSection } from '../../routes/app/server-route-state.ts';

export function SettingsRailRouter({ children }: { children: React.ReactNode }) {
    const panes = useOptionalDesktopPanes();
    return panes ? (
        <RouterProvider navigate={settingsRailNavigate(panes)}>{children}</RouterProvider>
    ) : (
        children
    );
}

export function useSettingsRailNavigate() {
    const panes = useOptionalDesktopPanes();
    const navigate = useNavigate();
    return panes ? settingsRailNavigate(panes) : (path: string) => navigate(path);
}

export function settingsRailNavigate(panes: Pick<DesktopPaneCommands, 'goTo'>) {
    return (path: string) => panes.goTo({ kind: 'app', path });
}

export function useSettingsExit(slug: string, fallback: string) {
    const panes = useOptionalDesktopPanes();
    return panes ? () => exitSettings(panes, slug, fallback) : null;
}

export function exitSettings(
    panes: Pick<DesktopPaneCommands, 'go' | 'navigate' | 'store'>,
    slug: string,
    fallback: string
) {
    const delta = deltaBeforeRun(
        panes.store.latest().primary,
        (location) =>
            location.kind === 'app' && resolveActiveSection(location.path, slug) === 'settings'
    );
    if (delta === null) {
        panes.navigate('primary', { kind: 'app', path: fallback }, 'replace');
    } else {
        panes.go('primary', delta);
    }
}
