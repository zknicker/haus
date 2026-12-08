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

/**
 * Close (⌘W) and Reopen Closed Tab (⌘⇧T). A closed tab keeps its whole
 * history and its pane and index, newest last, at most `closedTabLimit`.
 *
 * Closing several tabs at once (a multi-selection) records each as its own
 * closed tab, as Chrome's `TabRestoreService` does, so ⌘⇧T brings them back
 * one at a time. They close right to left, so each records its original index
 * and the leftmost reopens first, every reopen landing where it was.
 *
 * Closing the window's last tab leaves the window open on a fresh `home` tab,
 * as Capy does; when that last tab already shows Home, closing it does nothing.
 * Only a cross-window move (`releaseTabs`) empties a window.
 */
export function closeTabs(
    state: DesktopTabsState,
    tabIds: readonly string[],
    home: { location: TabLocation; newId: string }
): DesktopTabsState {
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

function closeTab(state: DesktopTabsState, tabId: string): DesktopTabsState {
    const pane = paneOfTab(state, tabId);
    const tab = state.tabs[tabId];
    if (!(pane && tab)) {
        return state;
    }
    const index = state[pane]?.tabIds.indexOf(tabId) ?? 0;
    const { [tabId]: _closed, ...tabs } = state.tabs;
    // Recorded before the removal, so a left pane closing with it marks it `closedPrimary`.
    const closed = [...state.closed, { index, pane, tab }].slice(-closedTabLimit);
    return { ...removeTab({ ...state, closed }, tabId), tabs };
}

/** The newest closed tab returns to its pane (reopening the second pane if it closed) at its index, selected. */
export function reopenClosedTab(state: DesktopTabsState): DesktopTabsState {
    const entry = state.closed.at(-1);
    if (!entry) {
        return state;
    }
    const closed = state.closed.slice(0, -1);
    // Ids are unique per window, but never let a reopen clobber a live tab.
    if (state.tabs[entry.tab.id]) {
        return { ...state, closed };
    }
    const restored = { ...state, closed, tabs: { ...state.tabs, [entry.tab.id]: entry.tab } };
    const placed =
        entry.pane === 'closedPrimary'
            ? reopenLeftPane(restored, entry.tab.id, entry.index)
            : insertTab(restored, entry.pane, entry.tab.id, entry.index);
    return selectTab(placed, entry.tab.id, { focus: true });
}

/**
 * A tab whose left pane has since closed brings that pane back, pushing the
 * one pane to the right; its other closed tabs then name it again. With two
 * panes already open, it joins the left one at its index.
 */
function reopenLeftPane(state: DesktopTabsState, tabId: string, index: number): DesktopTabsState {
    if (!state.primary || state.secondary) {
        return insertTab(state, 'primary', tabId, index);
    }
    return {
        ...state,
        closed: state.closed.map((entry) => ({ ...entry, pane: splitPane(entry.pane) })),
        primary: { selectedTabId: tabId, tabIds: [tabId] },
        secondary: state.primary,
    };
}

function splitPane(pane: ClosedDesktopTab['pane']): ClosedDesktopTab['pane'] {
    return pane === 'closedPrimary' ? 'primary' : 'secondary';
}

function closesOnlyHome(state: DesktopTabsState, tabIds: readonly string[], home: TabLocation) {
    const [only, ...rest] = allTabIds(state);
    const tab = only && rest.length === 0 && tabIds.includes(only) ? state.tabs[only] : undefined;
    return tab !== undefined && tabPageKey(currentLocation(tab)) === tabPageKey(home);
}

/** Primary row first, then secondary, left to right. */
function rowRank(state: DesktopTabsState, tabId: string): number {
    return allTabIds(state).indexOf(tabId);
}
