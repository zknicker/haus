import type { ComputerPermissionWatch } from '@haus/api';
import * as React from 'react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { useComputerInventoryRefresh } from '../servers/use-computer-inventory-refresh.ts';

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
    React.useEffect(() => {
        if (!active) {
            return;
        }
        const recheck = () => mutate({ computerId, serverId });
        window.addEventListener('focus', recheck);
        return () => window.removeEventListener('focus', recheck);
    }, [active, computerId, mutate, serverId]);
    return refresh;
}
