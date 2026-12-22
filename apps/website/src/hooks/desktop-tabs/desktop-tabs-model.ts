export type PaneSide = 'primary' | 'secondary';

export type TabLocation =
    | { kind: 'app'; path: string }
    | { kind: 'browser'; title: string; url: string; viewId: string }
    | { kind: 'newTab' };

export const newTabLocation: TabLocation = { kind: 'newTab' };

export interface TabPageState {
    scrollTop?: number;
}

export interface TabHistoryEntry {
    key: string;
    location: TabLocation;
    pageState: TabPageState;
}

export interface TabHistory {
    entries: readonly TabHistoryEntry[];
    index: number;
}

export interface DesktopTab {
    history: TabHistory;
    id: string;
}

export interface PaneState {
    selectedTabId: string;
    selection?: TabSelection;
    tabIds: readonly string[];
}

export interface TabSelection {
    anchorTabId: string;
    tabIds: readonly string[];
}

export interface TabBundle {
    activeTabId: string;
    tabs: readonly DesktopTab[];
}

export interface ClosedDesktopTab {
    index: number;
    pane: PaneSide | 'closedPrimary';
    tab: DesktopTab;
}

export interface DesktopTabsState {
    closed: readonly ClosedDesktopTab[];
    focusedPane: PaneSide;
    mru: readonly string[];
    openerRun?: OpenerRun;
    primary: PaneState | null;
    secondary: PaneState | null;
    tabs: Readonly<Record<string, DesktopTab>>;
}

export interface OpenerRun {
    lastOpenedTabId: string;
    openerTabId: string;
}

export const mountedTabLimit = 5;
export const tabHistoryLimit = 50;
export const closedTabLimit = 20;

export function shownTabIds(state: DesktopTabsState) {
    return [state.primary?.selectedTabId, state.secondary?.selectedTabId].filter(
        (id): id is string => id !== undefined
    );
}

export function allTabIds(state: DesktopTabsState) {
    return [...(state.primary?.tabIds ?? []), ...(state.secondary?.tabIds ?? [])];
}

export function paneOfTab(state: DesktopTabsState, tabId: string) {
    if (state.primary?.tabIds.includes(tabId)) {
        return 'primary' as const;
    }
    const pane: PaneSide | null = state.secondary?.tabIds.includes(tabId) ? 'secondary' : null;
    return pane;
}

export function currentEntry(tab: DesktopTab) {
    const entry = tab.history.entries[tab.history.index];
    if (!entry) {
        throw new Error(`Tab ${tab.id} has no current history entry.`);
    }
    return entry;
}

export function currentLocation(tab: DesktopTab) {
    return currentEntry(tab).location;
}

export function tabPageKey(location: TabLocation) {
    if (location.kind === 'browser') {
        return `browser:${location.viewId}`;
    }
    if (location.kind === 'newTab') {
        return 'newTab';
    }
    const pathname = location.path.split(/[?#]/u)[0] ?? '';
    const [, , , section = '', ...ids] = pathname.split('/');
    if (section === 'pulls') {
        return [section, ...ids].join('/');
    }
    return idSections.has(section) && ids[0] ? `${section}/${ids[0]}` : section;
}

export function opensBeside(location: TabLocation) {
    if (location.kind === 'browser') {
        return true;
    }
    if (location.kind === 'newTab') {
        return false;
    }
    return besideSections.has(tabPageKey(location).split('/')[0] ?? '');
}

const besideSections = new Set(['artifacts', 'files']);

const idSections = new Set(['agents', 'artifacts', 'captain', 'chats', 'files', 'issues', 'tasks']);
