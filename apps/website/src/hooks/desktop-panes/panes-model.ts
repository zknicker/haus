import {
    currentEntry,
    navigateHistory,
    newHistory,
    sameLocation,
    withoutPages,
} from './page-history.ts';

export type PaneSide = 'primary' | 'secondary';

export type PageLocation =
    | { kind: 'app'; path: string }
    | { kind: 'browser'; title: string; url: string; viewId: string };

export interface PageState {
    scrollTop?: number;
}

export interface PageEntry {
    key: string;
    location: PageLocation;
    pageState: PageState;
}

export interface PageHistory {
    entries: readonly PageEntry[];
    frameId: string;
    index: number;
}

export interface DesktopPanesState {
    focusedPane: PaneSide;
    primary: PageHistory;
    secondary: PageHistory | null;
}

export function initialPanes(location: PageLocation, entryKey: string) {
    return {
        focusedPane: 'primary',
        primary: newHistory(location, entryKey),
        secondary: null,
    } satisfies DesktopPanesState;
}

export function shownPane(state: DesktopPanesState, pane: PaneSide | null) {
    return pane !== null && state[pane] ? pane : state.focusedPane;
}

export function paneLocation(state: DesktopPanesState, pane: PaneSide) {
    const history = state[pane];
    return history ? currentEntry(history).location : null;
}

export function pageKey(location: PageLocation) {
    if (location.kind === 'browser') {
        return `browser:${location.viewId}`;
    }
    const pathname = location.path.split(/[?#]/u)[0] ?? '';
    const [, , , section = '', ...ids] = pathname.split('/');
    if (section === 'pulls') {
        return [section, ...ids].join('/');
    }
    return idSections.has(section) && ids[0] ? `${section}/${ids[0]}` : section;
}

export function opensBeside(location: PageLocation) {
    if (location.kind === 'browser') {
        return true;
    }
    const [section = '', id] = pageKey(location).split('/');
    return id !== undefined && besideSections.has(section);
}

export function navigatePane(
    state: DesktopPanesState,
    pane: PaneSide,
    location: PageLocation,
    mode: 'push' | 'replace',
    entryKey: string
) {
    const history = state[pane];
    if (!history || (mode === 'push' && sameLocation(currentEntry(history).location, location))) {
        return state;
    }
    return {
        ...state,
        [pane]: navigateHistory(history, location, mode, entryKey),
    } satisfies DesktopPanesState;
}

export function focusPane(state: DesktopPanesState, pane: PaneSide) {
    return state.focusedPane === pane || !state[pane] ? state : { ...state, focusedPane: pane };
}

export function goTo(state: DesktopPanesState, location: PageLocation, entryKey: string) {
    const pane =
        showsPage(state, 'secondary', location) && !showsPage(state, 'primary', location)
            ? 'secondary'
            : 'primary';
    return goToOn(state, pane, location, entryKey);
}

function goToOn(
    state: DesktopPanesState,
    pane: PaneSide,
    location: PageLocation,
    entryKey: string
) {
    return focusPane(navigatePane(state, pane, location, 'push', entryKey), pane);
}

function showsPage(state: DesktopPanesState, pane: PaneSide, location: PageLocation) {
    const shown = paneLocation(state, pane);
    return shown !== null && pageKey(shown) === pageKey(location);
}

export function openOnRight(state: DesktopPanesState, location: PageLocation, entryKey: string) {
    const opened = state.secondary
        ? navigatePane(state, 'secondary', location, 'push', entryKey)
        : { ...state, secondary: newHistory(location, entryKey) };
    return focusPane(opened, 'secondary');
}

export function openPage(
    state: DesktopPanesState,
    input: { entryKey: string; from: PaneSide | null; location: PageLocation }
) {
    const { entryKey, location } = input;
    const pane = shownPane(state, input.from);
    return opensBeside(location)
        ? openOnRight(state, location, entryKey)
        : goToOn(state, pane, location, entryKey);
}

export function openSettings(state: DesktopPanesState, location: PageLocation, entryKey: string) {
    const shown = currentEntry(state.primary).location;
    const within =
        shown.kind === 'app' && location.kind === 'app' && shown.path.startsWith(location.path);
    return within ? focusPane(state, 'primary') : goToOn(state, 'primary', location, entryKey);
}

export function closePane(state: DesktopPanesState, pane: PaneSide) {
    if (!state.secondary) {
        return state;
    }
    return {
        focusedPane: 'primary',
        primary: pane === 'primary' ? state.secondary : state.primary,
        secondary: null,
    } satisfies DesktopPanesState;
}

export function dropWebPage(
    state: DesktopPanesState,
    viewId: string,
    home: PageLocation,
    entryKey: string
) {
    const isGone = (location: PageLocation) =>
        location.kind === 'browser' && location.viewId === viewId;
    const primary = withoutPages(state.primary, isGone);
    const secondary = state.secondary && withoutPages(state.secondary, isGone);
    if (primary === state.primary && secondary === state.secondary) {
        return state;
    }
    if (primary && secondary) {
        return { ...state, primary, secondary } satisfies DesktopPanesState;
    }
    return {
        focusedPane: 'primary',
        primary: primary ?? secondary ?? newHistory(home, entryKey),
        secondary: null,
    } satisfies DesktopPanesState;
}

const besideSections = new Set(['artifacts', 'files']);

const idSections = new Set(['agents', 'artifacts', 'captain', 'chats', 'files', 'issues', 'tasks']);
