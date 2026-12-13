import {
    allTabIds,
    type DesktopTabsState,
    type PaneSide,
    paneOfTab,
    shownTabIds,
} from '../../hooks/desktop-tabs/desktop-tabs-model.ts';
import { desktopTabsReducer } from '../../hooks/desktop-tabs/desktop-tabs-reducer.ts';
import { slotTarget } from './tab-drag/tab-drag-projection.ts';
import type { TabDragView } from './tab-drag/tab-drag-view.ts';

export interface TabPlacement {
    focusedPane: PaneSide;
    panes: Readonly<Record<string, PaneSide>>;
    shown: readonly string[];
}

export interface TabFramePlacement {
    focusedPane: boolean;
    pane: PaneSide;
    shown: boolean;
    visible: boolean;
}

export function placeTabs(state: DesktopTabsState, drag: TabDragView | null) {
    const target = drag ? slotTarget(state, drag.draggingIds, drag.slot) : null;
    if (!(drag && target)) {
        return placementOf(state);
    }
    const moved = desktopTabsReducer(state, { kind: 'move', tabIds: drag.draggingIds, to: target });
    const collapses = state.secondary !== null && moved.secondary === null;
    if (!collapses) {
        return placementOf(moved);
    }
    const panes = Object.fromEntries(allTabIds(moved).map((id) => [id, target.pane]));
    return { focusedPane: target.pane, panes, shown: shownTabIds(moved) } satisfies TabPlacement;
}

export function layerTabIds(mounted: readonly string[], placement: TabPlacement) {
    return [...new Set([...mounted, ...placement.shown])]
        .filter((id) => id in placement.panes)
        .sort();
}

export function framePlacement(
    tabId: string,
    placement: TabPlacement,
    viewable: readonly string[]
) {
    const pane = placement.panes[tabId] ?? 'primary';
    const visible = placement.shown.includes(tabId);
    return {
        focusedPane: placement.focusedPane === pane,
        pane,
        shown: visible && viewable.includes(tabId),
        visible,
    } satisfies TabFramePlacement;
}

export function viewableTabIds(committedShown: readonly string[], drag: TabDragView | null) {
    if (!drag?.visiting) {
        return committedShown;
    }
    return committedShown.filter((id) => !drag.draggingIds.includes(id));
}

const placementOf: (state: DesktopTabsState) => TabPlacement = (state) => {
    const panes = Object.fromEntries(
        allTabIds(state).map<[string, PaneSide]>((id) => [id, paneOfTab(state, id) ?? 'primary'])
    );
    return {
        focusedPane: state.focusedPane,
        panes,
        shown: shownTabIds(state),
    } satisfies TabPlacement;
};
