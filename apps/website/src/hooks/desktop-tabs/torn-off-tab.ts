import { getDesktopBridge } from '../../lib/desktop-bridge.ts';
import type { TabBundle } from './desktop-tabs-model.ts';
import { parseTabBundle } from './desktop-tabs-storage.ts';

let claimed: { bundle: TabBundle | null; serverId: string } | null = null;

// WARNING: Electron hands over torn-off tabs only once per page load and StrictMode runs the initializer twice, so claim them once.
export function claimTornOffTabs(serverId: string): TabBundle | null {
    if (!claimed) {
        const value = getDesktopBridge()?.tabDragClaim?.(serverId) ?? null;
        claimed = { bundle: parseTabBundle(value), serverId };
    }
    return claimed.serverId === serverId ? claimed.bundle : null;
}
