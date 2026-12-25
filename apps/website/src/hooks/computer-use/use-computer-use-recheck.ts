import type { ComputerPermissionWatch } from '@haus/api';
import * as React from 'react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { useComputerInventoryRefresh } from '../servers/use-computer-inventory-refresh.ts';
import { useWindowEvent } from '../use-window-event.ts';

export function useComputerUseRecheck(input: {
    active: boolean;
    permission: ComputerPermissionWatch['permission'] | undefined;
    computerId: string;
    serverId: string;
}) {
    const refresh = useComputerInventoryRefresh();
    const { mutate } = refresh;
    const { active, computerId, serverId, permission } = input;
    const { mutate: watch } = hausTrpc.computer.watchPermission.useMutation();
    React.useEffect(() => {
        if (active && permission) {
            watch({ computerId, serverId, permission });
        }
    }, [active, computerId, serverId, permission, watch]);
    useWindowEvent('focus', () => mutate({ computerId, serverId }), active);
    return refresh;
}
