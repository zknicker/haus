import { newTab } from './desktop-tabs-history.ts';
import {
    allTabIds,
    type ClosedDesktopTab,
    closedTabLimit,
    currentLocation,
    type DesktopTabsState,
    paneOfTab,
    type TabLocation,
    tabPageKey,
} from './desktop-tabs-model.ts';
import { insertTab, putTab, removeTab, selectTab } from './desktop-tabs-panes.ts';

export function closeTabs(
    state: DesktopTabsState,
    tabIds: readonly string[],
    home: { location: TabLocation; newId: string }
) {
    const ordered = [...new Set(tabIds)].sort((a, b) => rowRank(state, b) - rowRank(state, a));
    if (closesOnlyHome(state, ordered, home.location)) {
        return state;
    }
    const closed = ordered.reduce(closeTab, state);
    if (closed.primary || !state.primary) {
        return closed;
    }
    const placed = insertTab(
        putTab(closed, newTab(home.newId, home.location, home.newId)),
        'primary',
        home.newId,
        0
    );
    return selectTab(placed, home.newId, { focus: true });
}

function closeTab(state: DesktopTabsState, tabId: string) {
    const pane = paneOfTab(state, tabId);
    const tab = state.tabs[tabId];
    if (!(pane && tab)) {
        return state;
    }
    const index = state[pane]?.tabIds.indexOf(tabId) ?? 0;
    const { [tabId]: _closed, ...tabs } = state.tabs;
    const closed = [...state.closed, { index, pane, tab }].slice(-closedTabLimit);
    return { ...removeTab({ ...state, closed }, tabId), tabs } satisfies DesktopTabsState;
}

export function reopenClosedTab(state: DesktopTabsState) {
    const entry = state.closed.at(-1);
    if (!entry) {
        return state;
    }
    const closed = state.closed.slice(0, -1);
    if (state.tabs[entry.tab.id]) {
        return { ...state, closed } satisfies DesktopTabsState;
    }
    const restored = { ...state, closed, tabs: { ...state.tabs, [entry.tab.id]: entry.tab } };
    const placed =
        entry.pane === 'closedPrimary'
            ? reopenLeftPane(restored, entry.tab.id, entry.index)
            : insertTab(restored, entry.pane, entry.tab.id, entry.index);
    return selectTab(placed, entry.tab.id, { focus: true });
}

function reopenLeftPane(state: DesktopTabsState, tabId: string, index: number) {
    if (!state.primary || state.secondary) {
        return insertTab(state, 'primary', tabId, index);
    }
    return {
        ...state,
        closed: state.closed.map((entry) => ({ ...entry, pane: splitPane(entry.pane) })),
        primary: { selectedTabId: tabId, tabIds: [tabId] },
        secondary: state.primary,
    } satisfies DesktopTabsState;
}

function splitPane(pane: ClosedDesktopTab['pane']) {
    return (pane === 'closedPrimary' ? 'primary' : 'secondary') satisfies ClosedDesktopTab['pane'];
}

function closesOnlyHome(state: DesktopTabsState, tabIds: readonly string[], home: TabLocation) {
    const [only, ...rest] = allTabIds(state);
    const tab = only && rest.length === 0 && tabIds.includes(only) ? state.tabs[only] : undefined;
    return tab !== undefined && tabPageKey(currentLocation(tab)) === tabPageKey(home);
}

function rowRank(state: DesktopTabsState, tabId: string) {
    return allTabIds(state).indexOf(tabId);
}
