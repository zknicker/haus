import type { ComputerUseReadiness } from '@haus/api';
import { useEffect } from 'react';
import { useComputerUseRecheck } from '../../hooks/computer-use/use-computer-use-recheck.ts';
import { usePermissionGuide } from '../../hooks/computer-use/use-permission-guide.ts';
import { useLocalComputerId } from '../../hooks/repos/use-local-computer-id.ts';
import { useComputers } from '../../hooks/servers/use-computers.ts';
import {
    type ComputerUsePermission,
    permissionSetupState,
    computerUsePermissions,
    missingComputerUsePermission,
    defaultComputerAppPath,
    wrongMacLine,
} from './computer-use-model.ts';
import { ComputerUseSetupDialog } from './computer-use-setup-dialog.tsx';
import { ComputerUseWarning } from './computer-use-warning.tsx';
import { computerLabel } from './presentation.ts';

export function ComputerUsePermissions({
    recheck,
    children,
    computerId,
    deviceName,
    onOpenChange,
    openId,
    online,
    readiness,
    serverId,
}: {
    recheck?: React.ReactNode;
    children?: (permission: ComputerUsePermission, local: boolean) => React.ReactNode;
    computerId: string;
    deviceName: string;
    onOpenChange: (id: ComputerUsePermission['id'] | null) => void;
    openId: ComputerUsePermission['id'] | null;
    online: boolean;
    readiness: ComputerUseReadiness | undefined;
    serverId: string;
}) {
    const computers = useComputers(serverId);
    const local = useLocalComputerId(serverId);
    const device = computers.data?.find((candidate) => candidate.id === computerId);
    const permissions = computerUsePermissions(readiness);
    const denied = missingComputerUsePermission(readiness);
    const next = denied ?? permissions.find((p) => p.state === 'unknown');
    const open = permissions.find((p) => p.id === openId);
    const { granted, watch } = permissionSetupState(online, open);
    useComputerUseRecheck({
        active: online && Boolean(open && device?.canChangeComputerUse),
        permission: watch,
        computerId,
        serverId,
    });
    const appPath = readiness?.appPath ?? defaultComputerAppPath;
    const here = local === computerId;
    const native = usePermissionGuide(here ? open : undefined, appPath, onOpenChange);
    const id = open?.id;
    const nextId = denied?.id;
    useEffect(() => {
        if (!openId) {
            return;
        }
        if (granted || !id) {
            onOpenChange(
                granted && id === 'accessibility' && nextId === 'screen-recording' ? nextId : null
            );
        }
    }, [granted, id, nextId, onOpenChange, openId]);
    return (
        <>
            {children && next ? (
                children(next, here)
            ) : (
                <ComputerUseWarning
                    readiness={readiness}
                    online={online}
                    permission={next}
                    local={here}
                    onSetup={onOpenChange}
                />
            )}
            {open && !native && !granted ? (
                <ComputerUseSetupDialog
                    key={open.id}
                    recheck={recheck}
                    appPath={appPath}
                    deviceName={deviceName}
                    online={online}
                    onClose={() => onOpenChange(null)}
                    permission={open}
                    onSettings={here ? () => window.location.assign(open.settingsUrl) : undefined}
                    wrongMac={wrongMacLine({
                        deviceName,
                        devices: (computers.data ?? []).map((d) => ({
                            id: d.id,
                            name: computerLabel(d),
                        })),
                        localComputerId: local,
                        targetId: computerId,
                    })}
                />
            ) : null}
        </>
    );
}
