import * as React from 'react';
import {
    useDesktopTabCommands,
    useDesktopTabs,
    useDesktopTabsSelector,
} from '../../hooks/desktop-tabs/desktop-tabs-context.ts';
import type { PaneSide } from '../../hooks/desktop-tabs/desktop-tabs-model.ts';
import {
    framePlacement,
    layerTabIds,
    placeTabs,
    type TabFramePlacement,
    viewableTabIds,
} from './desktop-tab-placement.ts';
import { useTabDragView } from './tab-drag/tab-drag-view.ts';

export type RenderTabFrame = (tabId: string, placement: TabFramePlacement) => React.ReactNode;

export const DesktopTabLayer = React.memo(function DesktopTabLayer({
    renderTab,
}: {
    renderTab: RenderTabFrame;
}) {
    const tabs = useDesktopTabs();
    const drag = useTabDragView();
    const placement = React.useMemo(() => placeTabs(tabs.state, drag), [tabs.state, drag]);
    const viewable = React.useMemo(
        () => viewableTabIds(tabs.shownTabIds, drag),
        [tabs.shownTabIds, drag]
    );
    const tabIds = React.useMemo(
        () => layerTabIds(tabs.mountedTabIds, placement),
        [tabs.mountedTabIds, placement]
    );
    return (
        <div className="desktop-tab-layer">
            {tabIds.map((tabId) => (
                <React.Fragment key={tabId}>
                    {renderTab(tabId, framePlacement(tabId, placement, viewable))}
                </React.Fragment>
            ))}
        </div>
    );
});

export function usePaneFocus(pane: PaneSide) {
    const { focusPane } = useDesktopTabCommands();
    const focused = useDesktopTabsSelector((state) => state.focusedPane === pane);
    return React.useCallback(() => {
        if (!focused) {
            focusPane(pane);
        }
    }, [focusPane, focused, pane]);
}
