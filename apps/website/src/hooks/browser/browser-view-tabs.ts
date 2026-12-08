import { type BrowserOpenRequest, newBrowserViewId } from '../../lib/desktop-browser.ts';
import {
    currentLocation,
    type DesktopTabsState,
    type TabLocation,
} from '../desktop-tabs/desktop-tabs-model.ts';

export type BrowserTabLocation = Extract<TabLocation, { kind: 'browser' }>;

export function browserOpenGesture(request: BrowserOpenRequest): 'auto' | 'backgroundTab' {
    return request.background ? 'backgroundTab' : 'auto';
}

export function newBrowserLocation(url: string, viewId = newBrowserViewId()): BrowserTabLocation {
    return { kind: 'browser', title: new URL(url).hostname, url, viewId };
}

export function tabShowingView(state: DesktopTabsState, viewId: string): string | null {
    for (const tab of Object.values(state.tabs)) {
        const location = currentLocation(tab);
        if (location.kind === 'browser' && location.viewId === viewId) {
            return tab.id;
        }
    }
    return null;
}

export function referencedViewIds(state: DesktopTabsState): Set<string> {
    const ids = new Set<string>();
    for (const tab of Object.values(state.tabs)) {
        for (const { location } of tab.history.entries) {
            if (location.kind === 'browser') {
                ids.add(location.viewId);
            }
        }
    }
    return ids;
}

export function focusedTabId(state: DesktopTabsState): string | null {
    return state[state.focusedPane]?.selectedTabId ?? null;
}

export function focusedViewId(state: DesktopTabsState): string | null {
    const tabId = focusedTabId(state);
    const tab = tabId ? state.tabs[tabId] : undefined;
    const location = tab ? currentLocation(tab) : null;
    return location?.kind === 'browser' ? location.viewId : null;
}
