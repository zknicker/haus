import { getDesktopBridge } from '../../lib/desktop-bridge.ts';
import type { TabBundle } from './desktop-tabs-model.ts';
import { parseTabBundle } from './desktop-tabs-storage.ts';

let claimed: { bundle: TabBundle | null; serverId: string } | null = null;

export function claimTornOffTabs(serverId: string) {
    if (!claimed) {
        const value = getDesktopBridge()?.tabDragClaim?.(serverId) ?? null;
        claimed = { bundle: parseTabBundle(value), serverId };
    }
    return (claimed.serverId === serverId ? claimed.bundle : null) satisfies TabBundle | null;
}
