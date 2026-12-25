import * as React from 'react';
import { useBrowserViews } from '../../hooks/browser/browser-views-context.ts';
import type { BrowserTab } from '../../lib/desktop-browser.ts';

export interface BrowserPageSource {
    takesFocus?: boolean;
    title: string;
    url: string;
    viewId: string;
}

export function useBrowserPage({ takesFocus = true, title, url, viewId }: BrowserPageSource) {
    const browser = useBrowserViews();
    const command = browser?.command;
    const ready = browser?.ready === true;
    const view = browser?.views.get(viewId) ?? null;
    const exists = view !== null;
    React.useEffect(() => {
        if (command && ready && !exists) {
            command({ kind: 'open', takesFocus, url, viewId });
        }
    }, [command, exists, ready, takesFocus, url, viewId]);
    const tab = React.useMemo(
        () => view ?? pendingView({ title, url, viewId }),
        [title, url, view, viewId]
    );
    return { tab, view };
}

function pendingView({ title, url, viewId }: BrowserPageSource) {
    return {
        canGoBack: false,
        canGoForward: false,
        error: null,
        faviconUrl: null,
        find: null,
        id: viewId,
        loading: true,
        title,
        url,
        zoomFactor: 1,
    } satisfies BrowserTab;
}
