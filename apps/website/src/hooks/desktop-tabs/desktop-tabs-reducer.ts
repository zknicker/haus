import { closeTabs, reopenClosedTab } from './desktop-tabs-closed.ts';
import { duplicateTabs, openTabAfter } from './desktop-tabs-commands.ts';
import { goHistory, savePageStateInHistory } from './desktop-tabs-history.ts';
import type {
    DesktopTabsState,
    PaneSide,
    TabBundle,
    TabLocation,
    TabPageState,
} from './desktop-tabs-model.ts';
import { moveTabs } from './desktop-tabs-move.ts';
import {
    goTo,
    navigateTab,
    openNewTabAtEnd,
    openPage,
    openSettings,
    openTabFrom,
} from './desktop-tabs-open.ts';
import { putTab, selectTab, syncMru } from './desktop-tabs-panes.ts';
import { extendSelection, type SelectionGesture } from './desktop-tabs-selection.ts';
import { adoptTabs, releaseTabs } from './desktop-tabs-transfer.ts';

export type DesktopTabsAction =
    | {
          kind: 'navigate';
          location: TabLocation;
          mode: 'push' | 'replace';
          newId: string;
          tabId: string;
      }
    | { kind: 'go'; delta: number; tabId: string }
    | { kind: 'goTo'; location: TabLocation; newId: string }
    | { fromTabId: string | null; kind: 'open'; location: TabLocation; newId: string }
    | {
          background: boolean;
          fromTabId: string | null;
          kind: 'openTab';
          location: TabLocation;
          newId: string;
      }
    | { kind: 'openSettings'; location: TabLocation; newId: string }
    | { kind: 'openNewTab'; location: TabLocation; newId: string }
    | { afterTabId: string; kind: 'openAfter'; location: TabLocation; newId: string }
    | { kind: 'duplicate'; newId: string; tabIds: readonly string[] }
    | { kind: 'select'; tabId: string }
    | { gesture: SelectionGesture; kind: 'extendSelection'; tabId: string }
    | { kind: 'focusPane'; pane: PaneSide }
    | { home: TabLocation; kind: 'close'; newId: string; tabIds: readonly string[] }
    | { kind: 'reopenClosed' }
    | { kind: 'move'; tabIds: readonly string[]; to: { index: number; pane: PaneSide } }
    | { bundle: TabBundle; kind: 'adopt'; to: { index: number; pane: PaneSide } }
    | { kind: 'release'; tabIds: readonly string[] }
    | { kind: 'savePageState'; pageState: TabPageState; tabId: string };

export function desktopTabsReducer(
    state: DesktopTabsState,
    action: DesktopTabsAction
): DesktopTabsState {
    const next = endOpenerRun(reduce(state, action), action);
    return next === state ? state : syncMru(next);
}

function endOpenerRun(state: DesktopTabsState, action: DesktopTabsAction): DesktopTabsState {
    if (!state.openerRun || openerRunActions.has(action.kind)) {
        return state;
    }
    const { openerRun: _ended, ...rest } = state;
    return rest;
}

const openerRunActions = new Set<DesktopTabsAction['kind']>([
    'focusPane',
    'go',
    'navigate',
    'openTab',
    'savePageState',
]);

export function initialDesktopTabs(
    location: TabLocation,
    ids: { entryKey: string; tabId: string }
): DesktopTabsState {
    return {
        closed: [],
        focusedPane: 'primary',
        mru: [ids.tabId],
        primary: { selectedTabId: ids.tabId, tabIds: [ids.tabId] },
        secondary: null,
        tabs: {
            [ids.tabId]: {
                history: { entries: [{ key: ids.entryKey, location, pageState: {} }], index: 0 },
                id: ids.tabId,
            },
        },
    };
}

function reduce(state: DesktopTabsState, action: DesktopTabsAction): DesktopTabsState {
    switch (action.kind) {
        case 'navigate':
            return navigateTab(state, action.tabId, action.location, action.mode, action.newId);
        case 'go':
            return goTab(state, action.tabId, action.delta);
        case 'goTo':
            return goTo(state, action);
        case 'open':
            return openPage(state, action);
        case 'openTab':
            return openTabFrom(state, action);
        case 'openSettings':
            return openSettings(state, action);
        case 'openNewTab':
            return openNewTabAtEnd(state, action);
        case 'openAfter':
            return openTabAfter(state, action);
        case 'duplicate':
            return duplicateTabs(state, action.tabIds, action.newId);
        case 'select':
            return selectTab(state, action.tabId, { focus: true });
        case 'extendSelection':
            return extendSelection(state, action.tabId, action.gesture);
        case 'focusPane':
            return focusPane(state, action.pane);
        case 'close':
            return closeTabs(state, action.tabIds, {
                location: action.home,
                newId: action.newId,
            });
        case 'reopenClosed':
            return reopenClosedTab(state);
        case 'move':
            return moveTabs(state, action.tabIds, action.to);
        case 'adopt':
            return adoptTabs(state, action.bundle, action.to);
        case 'release':
            return releaseTabs(state, action.tabIds);
        case 'savePageState': {
            const tab = state.tabs[action.tabId];
            return tab
                ? putTab(state, {
                      ...tab,
                      history: savePageStateInHistory(tab.history, action.pageState),
                  })
                : state;
        }
    }
}

function goTab(state: DesktopTabsState, tabId: string, delta: number) {
    const tab = state.tabs[tabId];
    const history = tab ? goHistory(tab.history, delta) : null;
    return tab && history ? putTab(state, { ...tab, history }) : state;
}

function focusPane(state: DesktopTabsState, pane: PaneSide): DesktopTabsState {
    return !state[pane] || state.focusedPane === pane ? state : { ...state, focusedPane: pane };
}
