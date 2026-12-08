import { getDesktopBridge } from '../../lib/desktop-bridge.ts';
import { allTabIds, type DesktopTabsState } from './desktop-tabs-model.ts';
import { bundleOf } from './desktop-tabs-transfer.ts';

export function canMoveToNewWindow(state: DesktopTabsState, tabIds: readonly string[]): boolean {
    const all = allTabIds(state);
    return (
        tabIds.length > 0 && tabIds.every((id) => all.includes(id)) && all.length > tabIds.length
    );
}

export async function moveTabsToNewWindow(
    state: DesktopTabsState,
    tabIds: readonly string[],
    window: { route: string; serverId: string }
): Promise<boolean> {
    const move = getDesktopBridge()?.tabMoveToNewWindow;
    const bundle = canMoveToNewWindow(state, tabIds) ? bundleOf(state, tabIds) : null;
    if (!(move && bundle)) {
        return false;
    }
    try {
        return (await move({ bundle, ...window })) === true;
    } catch (error) {
        console.warn('[Haus] Could not move tabs to a new window.', error);
        return false;
    }
}
