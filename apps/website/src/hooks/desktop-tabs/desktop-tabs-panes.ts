import {
    allTabIds,
    type ClosedDesktopTab,
    type DesktopTab,
    type DesktopTabsState,
    type PaneSide,
    type PaneState,
    paneOfTab,
    shownTabIds,
} from './desktop-tabs-model.ts';
import { collapseSelections, prunedSelection } from './desktop-tabs-selection.ts';

export function otherPane(pane: PaneSide) {
    return (pane === 'primary' ? 'secondary' : 'primary') satisfies PaneSide;
}

export function focusedTabId(state: DesktopTabsState) {
    return state[state.focusedPane]?.selectedTabId ?? state.primary?.selectedTabId ?? null;
}

export function putTab(state: DesktopTabsState, tab: DesktopTab) {
    return { ...state, tabs: { ...state.tabs, [tab.id]: tab } } satisfies DesktopTabsState;
}

export function insertTab(state: DesktopTabsState, pane: PaneSide, tabId: string, index: number) {
    const side = pane === 'secondary' && !state.primary ? 'primary' : pane;
    const row = state[side];
    if (!row) {
        return {
            ...state,
            [side]: { selectedTabId: tabId, tabIds: [tabId] },
        } satisfies DesktopTabsState;
    }
    const at = Math.max(0, Math.min(index, row.tabIds.length));
    const tabIds = [...row.tabIds.slice(0, at), tabId, ...row.tabIds.slice(at)];
    return { ...state, [side]: { ...row, tabIds } } satisfies DesktopTabsState;
}

export function insertAfter(state: DesktopTabsState, afterTabId: string, tabId: string) {
    const pane = paneOfTab(state, afterTabId) ?? 'primary';
    const index = (state[pane]?.tabIds.indexOf(afterTabId) ?? -1) + 1;
    return insertTab(state, pane, tabId, index);
}

export function selectTab(state: DesktopTabsState, tabId: string, { focus }: { focus: boolean }) {
    const pane = paneOfTab(state, tabId);
    const single = collapseSelections(state);
    const row = pane ? single[pane] : null;
    if (!(pane && row)) {
        return state;
    }
    return {
        ...single,
        [pane]: row.selectedTabId === tabId ? row : { ...row, selectedTabId: tabId },
        focusedPane: focus ? pane : state.focusedPane,
    } satisfies DesktopTabsState;
}

export function removeTab(state: DesktopTabsState, tabId: string) {
    const pane = paneOfTab(state, tabId);
    const row = pane ? state[pane] : null;
    if (!(pane && row)) {
        return state;
    }
    const remaining = row.tabIds.filter((id) => id !== tabId);
    const nextRow: PaneState | null =
        remaining.length === 0
            ? null
            : prunedSelection({
                  ...row,
                  selectedTabId:
                      row.selectedTabId === tabId
                          ? (neighbor(row.tabIds, tabId) ?? remaining[0] ?? '')
                          : row.selectedTabId,
                  tabIds: remaining,
              });
    let next: DesktopTabsState = { ...state, [pane]: nextRow };
    if (!next.primary && next.secondary) {
        next = {
            ...next,
            closed: next.closed.map((entry) => ({ ...entry, pane: promotedPane(entry.pane) })),
            primary: next.secondary,
            secondary: null,
        };
    }
    if (!next[next.focusedPane]) {
        next = { ...next, focusedPane: 'primary' };
    }
    return next;
}

export function syncMru(state: DesktopTabsState) {
    const live = new Set(allTabIds(state));
    const mru = [...new Set([...shownTabIds(state), ...state.mru, ...live])].filter((id) =>
        live.has(id)
    );
    const same =
        mru.length === state.mru.length && mru.every((id, index) => state.mru[index] === id);
    return (same ? state : { ...state, mru }) satisfies DesktopTabsState;
}

function promotedPane(pane: ClosedDesktopTab['pane']) {
    return (pane === 'secondary' ? 'primary' : 'closedPrimary') satisfies ClosedDesktopTab['pane'];
}

function neighbor(row: readonly string[], tabId: string) {
    const index = row.indexOf(tabId);
    return row[index + 1] ?? row[index - 1] ?? null;
}
