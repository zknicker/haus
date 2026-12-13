import { isMacPlatform } from '../../../hooks/browser/browser-shortcut-keys.ts';
import type { DesktopTabsApi } from '../../../hooks/desktop-tabs/desktop-tabs-context.ts';
import { paneOfTab } from '../../../hooks/desktop-tabs/desktop-tabs-model.ts';
import { desktopTabsReducer } from '../../../hooks/desktop-tabs/desktop-tabs-reducer.ts';
import {
    isTabSelected,
    paneSelection,
    type SelectionGesture,
} from '../../../hooks/desktop-tabs/desktop-tabs-selection.ts';
import { measureBand } from './tab-band-dom.ts';
import { draggedBoxes, type Point } from './tab-drag-geometry.ts';

export function pressTab(
    tabs: DesktopTabsApi,
    tabId: string,
    modifiers: Pick<PointerEvent, 'ctrlKey' | 'metaKey' | 'shiftKey'>
) {
    const pane = paneOfTab(tabs.state, tabId);
    if (!pane) {
        return null;
    }
    const gesture = selectionGesture(modifiers);
    let next = tabs.state;
    let collapseOnClick = false;
    if (gesture) {
        tabs.extendSelection(tabId, gesture);
        next = desktopTabsReducer(next, { gesture, kind: 'extendSelection', tabId });
    } else if (isTabSelected(next, tabId) && paneSelection(next, pane).length > 1) {
        collapseOnClick = true;
        tabs.focusPane(pane);
    } else {
        tabs.select(tabId);
        next = desktopTabsReducer(next, { kind: 'select', tabId });
    }
    const tabIds = paneSelection(next, pane);
    return (tabIds.includes(tabId) ? { collapseOnClick, tabIds } : null) satisfies {
        collapseOnClick: boolean;
        tabIds: readonly string[];
    } | null;
}

export function blockGrab(
    band: HTMLElement,
    element: Element,
    tabIds: readonly string[],
    tabId: string,
    point: Point
) {
    const rect = element.getBoundingClientRect();
    const layout = measureBand(band);
    const gap = layout.rows.find((row) => row.tabs.some((tab) => tab.id === tabId))?.gap ?? 0;
    const before = draggedBoxes(layout, tabIds.slice(0, Math.max(0, tabIds.indexOf(tabId))));
    const lead = before.reduce((sum, box) => sum + box.width + gap, 0);
    return { x: point.x - rect.left + lead, y: point.y - rect.top } satisfies Point;
}

function selectionGesture(modifiers: Pick<PointerEvent, 'ctrlKey' | 'metaKey' | 'shiftKey'>) {
    const command = isMacPlatform() ? modifiers.metaKey : modifiers.ctrlKey;
    if (modifiers.shiftKey) {
        return (command ? 'addRange' : 'range') satisfies SelectionGesture | null;
    }
    return (command ? 'toggle' : null) satisfies SelectionGesture | null;
}
