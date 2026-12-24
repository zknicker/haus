import * as React from 'react';
import type { BrowserPageLocation } from '../../hooks/browser/browser-view-panes.ts';
import { useDesktopPaneCommands } from '../../hooks/desktop-panes/desktop-panes-context.ts';
import type { PaneSide } from '../../hooks/desktop-panes/panes-model.ts';
import type { BrowserTab } from '../../lib/desktop-browser.ts';
import { BrowserPage } from './browser-page.tsx';
import { useBrowserPage } from './use-browser-page.ts';

export function BrowserPanePage({
    location,
    pane,
}: {
    location: BrowserPageLocation;
    pane: PaneSide;
}) {
    const { tab, view } = useBrowserPage(location);
    useSyncBrowserLocation(pane, location, view);
    return <BrowserPage className="min-h-0 flex-1" key={location.viewId} tab={tab} />;
}

function useSyncBrowserLocation(
    pane: PaneSide,
    location: BrowserPageLocation,
    view: BrowserTab | null
) {
    const { navigate } = useDesktopPaneCommands();
    const settled = view && !view.loading && !view.error ? view : null;
    const url = settled?.url;
    const title = settled?.title;
    React.useEffect(() => {
        if (
            url === undefined ||
            title === undefined ||
            (url === location.url && title === location.title)
        ) {
            return;
        }
        navigate(pane, { ...location, title, url }, 'replace');
    }, [location, navigate, pane, title, url]);
}
