import type { DesktopTabsState, PaneSide } from '../../hooks/desktop-tabs/desktop-tabs-model.ts';
import { paneOfTab } from '../../hooks/desktop-tabs/desktop-tabs-model.ts';

export function tabPaneMove(state: DesktopTabsState, tabIds: readonly string[]) {
    const pane = tabIds[0] ? paneOfTab(state, tabIds[0]) : null;
    const many = tabIds.length > 1;
    if (pane === 'secondary') {
        return {
            label: many ? 'Move tabs to left pane' : 'Move to left pane',
            to: { index: state.primary?.tabIds.length ?? 0, pane: 'primary' },
        } satisfies { label: string; to: { index: number; pane: PaneSide } } | null;
    }
    const all = (state.primary?.tabIds.length ?? 0) <= tabIds.length;
    if (pane !== 'primary' || (all && !state.secondary)) {
        return null;
    }
    return {
        label: many ? 'Move tabs to right pane' : 'Move to right pane',
        to: { index: state.secondary?.tabIds.length ?? 0, pane: 'secondary' },
    } satisfies { label: string; to: { index: number; pane: PaneSide } } | null;
}
