import * as React from 'react';
import type { BrowserTabLocation } from '../../hooks/browser/browser-view-tabs.ts';
import { useBrowserViews } from '../../hooks/browser/browser-views-context.ts';
import { useDesktopTabCommands } from '../../hooks/desktop-tabs/desktop-tabs-context.ts';
import type { BrowserTab } from '../../lib/desktop-browser.ts';
import { BrowserPage } from './browser-page.tsx';

export function BrowserTabPage({
    className,
    location,
    tabId,
}: {
    className?: string;
    location: BrowserTabLocation;
    tabId: string;
}) {
    const browser = useBrowserViews();
    const view = browser?.views.get(location.viewId) ?? null;
    useOpenBrowserView(location, view !== null);
    useSyncBrowserLocation(tabId, location, view);
    const tab = React.useMemo(() => view ?? pendingView(location), [location, view]);
    return <BrowserPage className={className} key={location.viewId} tab={tab} />;
}

function useOpenBrowserView(location: BrowserTabLocation, exists: boolean) {
    const browser = useBrowserViews();
    const command = browser?.command;
    const ready = browser?.ready === true;
    const { url, viewId } = location;
    React.useEffect(() => {
        if (!(command && ready) || exists) {
            return;
        }
        command({ kind: 'open', url, viewId });
    }, [command, exists, ready, url, viewId]);
}

function useSyncBrowserLocation(
    tabId: string,
    location: BrowserTabLocation,
    view: BrowserTab | null
) {
    const { navigate } = useDesktopTabCommands();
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
        navigate(tabId, { ...location, title, url }, 'replace');
    }, [location, navigate, tabId, title, url]);
}

function pendingView(location: BrowserTabLocation) {
    return {
        canGoBack: false,
        canGoForward: false,
        error: null,
        faviconUrl: null,
        find: null,
        id: location.viewId,
        loading: true,
        title: location.title,
        url: location.url,
        zoomFactor: 1,
    } satisfies BrowserTab;
}
