import * as React from 'react';
import { getDesktopBridge } from '../../lib/desktop-bridge.ts';
import { parseBrowserOpenRequest } from '../../lib/desktop-browser.ts';
import type { DesktopPaneCommands } from '../desktop-panes/desktop-panes-context.ts';
import { openWithGesture } from '../desktop-panes/pane-navigation.ts';
import { browserOpenGesture, newBrowserLocation, paneOfView } from './browser-view-panes.ts';
import { heldBrowserViews } from './held-browser-views.ts';
import { useBrowserWorkspaceLinks, type WebLinkOpen } from './use-browser-workspace-links.ts';

export function useBrowserViewRequests(panes: DesktopPaneCommands) {
    const openUrl = React.useCallback(
        ({ from, gesture, url }: WebLinkOpen, viewId?: string) =>
            openWithGesture(panes, from, newBrowserLocation(url, viewId), gesture),
        [panes]
    );
    useBrowserWorkspaceLinks(openUrl);
    React.useEffect(() => {
        const bridge = getDesktopBridge();
        const paneOf = (viewId: unknown) =>
            typeof viewId === 'string'
                ? paneOfView(panes.store.latest(), heldBrowserViews(), viewId)
                : null;
        const stopRequests = bridge?.onBrowserOpenRequest?.((value) => {
            const request = parseBrowserOpenRequest(value);
            if (request) {
                openUrl(
                    {
                        from: paneOf(request.openerId),
                        gesture: browserOpenGesture(request),
                        url: request.url,
                    },
                    request.viewId ?? undefined
                );
            }
        });
        const stopFocus = bridge?.onBrowserFocus?.((viewId) => {
            const pane = paneOf(viewId);
            if (pane) {
                panes.focusPane(pane);
            }
        });
        const stopClosed = bridge?.onBrowserClosed?.((viewId) => {
            if (typeof viewId === 'string') {
                panes.dropWebPage(viewId);
            }
        });
        return () => {
            stopRequests?.();
            stopFocus?.();
            stopClosed?.();
        };
    }, [openUrl, panes]);
}
