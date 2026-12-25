import * as React from 'react';
import { DesktopPanesContext } from '../../hooks/desktop-panes/desktop-panes-context.ts';
import type { PageLocation } from '../../hooks/desktop-panes/panes-model.ts';
import { useDesktopPanesController } from '../../hooks/desktop-panes/use-desktop-panes-controller.ts';
import { usePaneShortcuts } from '../../hooks/desktop-panes/use-pane-shortcuts.ts';
import { serverRoute } from '../servers/server-routes.ts';

export function DesktopPanesProvider({
    children,
    seed,
    serverId,
    slug,
}: {
    children: React.ReactNode;
    seed: PageLocation | null;
    serverId: string;
    slug: string;
}) {
    const home = React.useMemo(
        () => ({ kind: 'app', path: serverRoute(slug) }) satisfies PageLocation,
        [slug]
    );
    const commands = useDesktopPanesController({ home, seed, serverId });
    return (
        <DesktopPanesContext value={commands}>
            <PaneShortcuts />
            {children}
        </DesktopPanesContext>
    );
}

function PaneShortcuts() {
    usePaneShortcuts();
    return null;
}
