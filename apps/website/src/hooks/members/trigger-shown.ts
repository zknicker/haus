import type { Trigger } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { changeItem, removeItem, shown } from '../../lib/instant-write.ts';

export function triggerShown(
    serverId: string,
    triggerId: string,
    change: (trigger: Trigger) => Trigger
) {
    return [
        shown(hausTrpc.trigger.list, { serverId }, (triggers) =>
            changeItem(triggers, (trigger) => trigger.id === triggerId, change)
        ),
    ];
}

export function triggerRemovedShown(serverId: string, triggerId: string) {
    return [
        shown(hausTrpc.trigger.list, { serverId }, (triggers) =>
            removeItem(triggers, (trigger) => trigger.id === triggerId)
        ),
    ];
}
