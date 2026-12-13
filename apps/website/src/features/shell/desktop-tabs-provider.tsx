import type * as React from 'react';
import {
    DesktopTabsContext,
    useDesktopTabs,
} from '../../hooks/desktop-tabs/desktop-tabs-context.ts';
import type { TabLocation } from '../../hooks/desktop-tabs/desktop-tabs-model.ts';
import { useDesktopTabShortcuts } from '../../hooks/desktop-tabs/use-desktop-tab-shortcuts.ts';
import { useDesktopTabsController } from '../../hooks/desktop-tabs/use-desktop-tabs-controller.ts';
import { serverRoute } from '../servers/server-routes.ts';
import { useTabMenuBar } from './use-tab-menu-bar.ts';

export function DesktopTabsProvider({
    children,
    seed,
    serverId,
    slug,
}: {
    children: React.ReactNode;
    seed: TabLocation | null;
    serverId: string;
    slug: string;
}) {
    return (
        <ServerTabs key={serverId} seed={seed} serverId={serverId} slug={slug}>
            {children}
        </ServerTabs>
    );
}

function ServerTabs({
    children,
    seed,
    serverId,
    slug,
}: {
    children: React.ReactNode;
    seed: TabLocation | null;
    serverId: string;
    slug: string;
}) {
    const home: TabLocation = {
        kind: 'app',
        path: serverRoute(slug),
    };
    const commands = useDesktopTabsController({ home, seed, serverId });
    return (
        <DesktopTabsContext value={commands}>
            <TabMenusAndShortcuts />
            {children}
        </DesktopTabsContext>
    );
}

function TabMenusAndShortcuts() {
    const tabs = useDesktopTabs();
    useDesktopTabShortcuts(tabs);
    useTabMenuBar(tabs);
    return null;
}
