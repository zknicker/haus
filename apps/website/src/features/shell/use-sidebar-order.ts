import * as React from 'react';
import {
    newcomersIn,
    orderSidebarIds,
    type SidebarOrderKind,
    sidebarOrderKey,
    storedSidebarOrder,
    writeSidebarOrder,
} from './sidebar-order.ts';

// WARNING: the stored order is read once; mount the caller keyed by the Server.
export function useSidebarOrder(kind: SidebarOrderKind, serverId: string, ids: readonly string[]) {
    const [storedIds, setStoredIds] = React.useState(() => storedSidebarOrder(kind, serverId));
    const orderedIds = React.useMemo(
        () => orderSidebarIds(ids, storedIds, newcomersIn[kind]),
        [ids, kind, storedIds]
    );
    const saveOrder = React.useCallback(
        (nextIds: readonly string[]) => {
            setStoredIds([...nextIds]);
            const storage = globalThis.window?.localStorage;
            if (storage) {
                writeSidebarOrder(storage, sidebarOrderKey(kind, serverId), nextIds);
            }
        },
        [kind, serverId]
    );
    return { orderedIds, saveOrder };
}
