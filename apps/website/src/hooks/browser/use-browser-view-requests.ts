import * as React from 'react';
import { getDesktopBridge } from '../../lib/desktop-bridge.ts';
import { parseBrowserOpenRequest } from '../../lib/desktop-browser.ts';
import type { DesktopTabsApi } from '../desktop-tabs/desktop-tabs-context.ts';
import { paneOfTab } from '../desktop-tabs/desktop-tabs-model.ts';
import { openWithGesture } from '../desktop-tabs/tab-navigation.ts';
import { browserOpenGesture, newBrowserLocation, tabShowingView } from './browser-view-tabs.ts';
import { useBrowserWorkspaceLinks, type WebLinkOpen } from './use-browser-workspace-links.ts';

export function useBrowserViewRequests(tabs: DesktopTabsApi) {
    const latest = React.useRef(tabs);
    latest.current = tabs;
    const openUrl = React.useCallback((request: WebLinkOpen, viewId?: string) => {
        openWithGesture(
            latest.current,
            request.fromTabId,
            newBrowserLocation(request.url, viewId),
            request.gesture
        );
    }, []);
    useBrowserWorkspaceLinks(openUrl);
    React.useEffect(() => {
        const bridge = getDesktopBridge();
        const stopRequests = bridge?.onBrowserOpenRequest?.((value) => {
            const request = parseBrowserOpenRequest(value);
            if (request) {
                const { state } = latest.current;
                openUrl(
                    {
                        fromTabId: request.openerId
                            ? tabShowingView(state, request.openerId)
                            : null,
                        gesture: browserOpenGesture(request),
                        url: request.url,
                    },
                    request.viewId ?? undefined
                );
            }
        });
        const stopFocus = bridge?.onBrowserFocus?.((viewId) => {
            const { state, focusPane } = latest.current;
            const tabId = typeof viewId === 'string' ? tabShowingView(state, viewId) : null;
            const pane = tabId ? paneOfTab(state, tabId) : null;
            if (pane) {
                focusPane(pane);
            }
        });
        const stopClosed = bridge?.onBrowserClosed?.((viewId) => {
            const { state, close } = latest.current;
            const tabId = typeof viewId === 'string' ? tabShowingView(state, viewId) : null;
            if (tabId) {
                close([tabId]);
            }
        });
        return () => {
            stopRequests?.();
            stopFocus?.();
            stopClosed?.();
        };
    }, [openUrl]);
}
