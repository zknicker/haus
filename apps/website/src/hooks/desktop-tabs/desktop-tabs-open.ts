import { navigateHistory, newTab, sameLocation } from './desktop-tabs-history.ts';
import {
    currentLocation,
    type DesktopTabsState,
    opensBeside,
    paneOfTab,
    type TabLocation,
    tabPageKey,
} from './desktop-tabs-model.ts';
import { focusedTabId, insertAfter, insertTab, putTab, selectTab } from './desktop-tabs-panes.ts';

export function goTo(state: DesktopTabsState, input: { location: TabLocation; newId: string }) {
    const tabId = state.primary?.selectedTabId;
    if (!tabId) {
        return appendSelected(state, 'primary', input.location, input.newId);
    }
    return selectTab(navigateTab(state, tabId, input.location, 'push', input.newId), tabId, {
        focus: true,
    });
}

export function openPage(
    state: DesktopTabsState,
    input: { fromTabId: string | null; location: TabLocation; newId: string }
) {
    if (opensBeside(input.location)) {
        return openInRightPane(state, input);
    }
    const { location, newId } = input;
    const source =
        input.fromTabId && paneOfTab(state, input.fromTabId)
            ? input.fromTabId
            : focusedTabId(state);
    const pane = source ? paneOfTab(state, source) : null;
    if (!(source && pane)) {
        return appendSelected(state, 'primary', location, newId);
    }
    const existing = state[pane]?.tabIds.find(
        (id) => id !== source && samePage(state, id, location)
    );
    if (existing) {
        return selectTab(navigateTab(state, existing, location, 'push', newId), existing, {
            focus: true,
        });
    }
    const placed = insertFromOpener(putTab(state, newTab(newId, location, newId)), source, newId);
    return selectTab(placed, newId, { focus: true });
}

function openInRightPane(
    state: DesktopTabsState,
    input: { fromTabId: string | null; location: TabLocation; newId: string }
) {
    const { fromTabId, location, newId } = input;
    const right = state.secondary;
    if (!right) {
        return appendSelected(state, state.primary ? 'secondary' : 'primary', location, newId);
    }
    const existing = samePage(state, right.selectedTabId, location)
        ? right.selectedTabId
        : right.tabIds.find((id) => samePage(state, id, location));
    if (existing) {
        return selectTab(navigateTab(state, existing, location, 'push', newId), existing, {
            focus: true,
        });
    }
    const after =
        fromTabId && paneOfTab(state, fromTabId) === 'secondary' ? fromTabId : right.selectedTabId;
    const created = putTab(state, newTab(newId, location, newId));
    return selectTab(insertAfter(created, after, newId), newId, { focus: true });
}

export function openTabFrom(
    state: DesktopTabsState,
    input: { background: boolean; fromTabId: string | null; location: TabLocation; newId: string }
) {
    const { background, location, newId } = input;
    const source =
        input.fromTabId && paneOfTab(state, input.fromTabId)
            ? input.fromTabId
            : state.primary?.selectedTabId;
    if (!source) {
        return appendSelected(state, 'primary', location, newId);
    }
    const placed = insertFromOpener(putTab(state, newTab(newId, location, newId)), source, newId);
    return (
        background ? placed : selectTab(placed, newId, { focus: true })
    ) satisfies DesktopTabsState;
}

export function openSettings(
    state: DesktopTabsState,
    input: { location: TabLocation; newId: string }
) {
    const { location, newId } = input;
    const tabId = state.primary?.selectedTabId;
    if (!tabId) {
        return appendSelected(state, 'primary', location, newId);
    }
    const tab = state.tabs[tabId];
    const shown = tab ? currentLocation(tab) : null;
    const within =
        shown?.kind === 'app' && location.kind === 'app' && shown.path.startsWith(location.path);
    const navigated = within ? state : navigateTab(state, tabId, location, 'push', newId);
    return selectTab(navigated, tabId, { focus: true });
}

export function openOnRight(
    state: DesktopTabsState,
    input: { location: TabLocation; newId: string }
) {
    return appendSelected(state, 'secondary', input.location, input.newId);
}

export function openNewTabAtEnd(
    state: DesktopTabsState,
    input: { location: TabLocation; newId: string }
) {
    const current = focusedTabId(state);
    const pane = (current && paneOfTab(state, current)) || 'primary';
    const end = state[pane]?.tabIds.length ?? 0;
    const created = putTab(state, newTab(input.newId, input.location, input.newId));
    return selectTab(insertTab(created, pane, input.newId, end), input.newId, { focus: true });
}

export function insertFromOpener(state: DesktopTabsState, openerTabId: string, tabId: string) {
    const run = state.openerRun;
    const pane = paneOfTab(state, openerTabId);
    const after =
        run?.openerTabId === openerTabId && pane && paneOfTab(state, run.lastOpenedTabId) === pane
            ? run.lastOpenedTabId
            : openerTabId;
    return {
        ...insertAfter(state, after, tabId),
        openerRun: { lastOpenedTabId: tabId, openerTabId },
    } satisfies DesktopTabsState;
}

export function navigateTab(
    state: DesktopTabsState,
    tabId: string,
    location: TabLocation,
    mode: 'push' | 'replace',
    entryKey: string
) {
    const tab = state.tabs[tabId];
    if (!tab || (mode === 'push' && sameLocation(currentLocation(tab), location))) {
        return state;
    }
    return putTab(state, {
        ...tab,
        history: navigateHistory(tab.history, location, mode, entryKey),
    });
}

function appendSelected(
    state: DesktopTabsState,
    pane: 'primary' | 'secondary',
    location: TabLocation,
    tabId: string
) {
    const row = state[pane];
    const index = row ? row.tabIds.indexOf(row.selectedTabId) + 1 : 0;
    const placed = insertTab(putTab(state, newTab(tabId, location, tabId)), pane, tabId, index);
    return selectTab(placed, tabId, { focus: true });
}

function samePage(state: DesktopTabsState, tabId: string, location: TabLocation) {
    const tab = state.tabs[tabId];
    return tab !== undefined && tabPageKey(currentLocation(tab)) === tabPageKey(location);
}
