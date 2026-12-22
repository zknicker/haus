import type { ComputerUseDeviceInput } from '@haus/api';
import { Button } from '@heroui/react';
import { useState } from 'react';
import { LoadingMark } from '../../components/ui/loading-mark.tsx';
import { useSetComputerUseEnabled } from '../../hooks/computer-use/use-computer-use-enabled.ts';
import { useLiveSetup } from '../../hooks/computer-use/use-live-setup.ts';
import { useComputers } from '../../hooks/servers/use-computers.ts';
import { type ComputerUsePermission, computerUseNeedsGrant } from './computer-use-model.ts';
import { ComputerUsePermissions } from './computer-use-permissions.tsx';
import { computerLabel } from './presentation.ts';

function installCopy(name: string) {
    return {
        available: `Haus will install Screen Relay and its Homebrew packages on ${name}. You can then view other apps and sign-in windows.`,
        failed: `Installation failed. Check the network and disk space on ${name}, then try again.`,
        'needs-node': `Install Node.js 22 or later with npm on ${name}, then try again.`,
        'needs-homebrew': `Install Homebrew on ${name}, then try again.`,
        'needs-tools': `Install Xcode Command Line Tools on ${name}, then try again.`,
    };
}

export function LiveScreenSetup({ computerId, serverId }: ComputerUseDeviceInput) {
    const computers = useComputers(serverId);
    const device = computers.data?.find((computer) => computer.id === computerId);
    const [permission, setPermission] = useState<ComputerUsePermission['id'] | null>(null);
    const enable = useSetComputerUseEnabled(serverId);
    const setup = useLiveSetup();
    if (!device) {
        return null;
    }
    const name = computerLabel(device);
    if (!device.computerUseEnabled || enable.isPending) {
        return (
            <>
                <p>
                    For pop-ups and other apps, allow Captains to see and control {name} while it’s
                    unlocked.
                </p>
                {enable.error ? <p role="alert">{enable.error.message}</p> : null}
                <Button
                    size="sm"
                    variant="secondary"
                    isPending={enable.isPending}
                    onPress={() => enable.mutate({ computerId, serverId, enabled: true })}
                >
                    Turn on Computer use
                </Button>
            </>
        );
    }
    const readiness = device.reportedInventory?.computerUse;
    const status = readiness?.liveScreen;
    if (status === 'installing' || (setup.isPending && setup.variables?.action === 'install')) {
        return (
            <div className="flex items-center gap-2" role="status">
                <LoadingMark aria-hidden />
                Installing on {name}. You can close this window.
            </div>
        );
    }
    if (!readiness?.installed || !status) {
        return (
            <p role="status">
                Waiting for {name} to report screen access. Check for a Haus Computer update if this
                continues.
            </p>
        );
    }
    if (status !== 'installed') {
        return (
            <>
                <p role="status">{installCopy(name)[status]}</p>
                <Button
                    size="sm"
                    variant="secondary"
                    onPress={() => setup.mutate({ computerId, serverId, action: 'install' })}
                >
                    {status === 'available' ? 'Install Screen Relay' : 'Retry installation'}
                </Button>
                {setup.error ? <p role="alert">{setup.error.message}</p> : null}
            </>
        );
    }
    if (computerUseNeedsGrant(readiness)) {
        return (
            <>
                <ComputerUsePermissions
                    computerId={computerId}
                    serverId={serverId}
                    deviceName={name}
                    online
                    readiness={readiness}
                    openId={permission}
                    onOpenChange={setPermission}
                />
                <Button
                    size="sm"
                    variant="secondary"
                    isPending={setup.isPending}
                    onPress={() => setup.mutate({ computerId, serverId, action: 'check' })}
                >
                    Check again
                </Button>
                {setup.error ? <p role="alert">{setup.error.message}</p> : null}
            </>
        );
    }
    return (
        <p role="status">
            Setup complete. Keep {name} unlocked. Live asks before showing other apps and
            notifications.
        </p>
    );
}
