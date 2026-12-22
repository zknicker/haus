import type { ComputerUseDeviceInput } from '@haus/api';
import { Button } from '@heroui/react';
import { useState } from 'react';
import { LoadingMark } from '../../components/ui/loading-mark.tsx';
import { useSetComputerUseEnabled } from '../../hooks/computer-use/use-computer-use-enabled.ts';
import { useLiveSetup } from '../../hooks/computer-use/use-live-setup.ts';
import { useComputers } from '../../hooks/servers/use-computers.ts';
import { type ComputerUsePermission, computerUseNeedsGrant } from './computer-use-model.ts';
import { ComputerUsePermissions } from './computer-use-permissions.tsx';
import { LiveSetupItem, LiveReady } from './live-setup-item.tsx';
import { computerLabel } from './presentation.ts';

function installCopy(name: string) {
    return {
        available: `Requires Screen Relay and its Homebrew packages on ${name}.`,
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
            <LiveSetupItem
                surface="desktop"
                description="Captains can see and control this Mac while it’s unlocked."
                error={enable.error?.message}
            >
                <Button
                    size="sm"
                    variant="secondary"
                    aria-label="Turn on Computer use"
                    isPending={enable.isPending}
                    onPress={() => enable.mutate({ computerId, serverId, enabled: true })}
                >
                    Turn on
                </Button>
            </LiveSetupItem>
        );
    }
    const readiness = device.reportedInventory?.computerUse;
    const status = readiness?.liveScreen;
    if (status === 'installing' || (setup.isPending && setup.variables.action === 'install')) {
        return (
            <LiveSetupItem surface="desktop" description="Installing Screen Relay…">
                <LoadingMark aria-hidden />
            </LiveSetupItem>
        );
    }
    if (!readiness?.installed || !status) {
        return (
            <LiveSetupItem
                surface="desktop"
                description={
                    readiness ? 'Update Haus Computer to continue.' : 'Checking screen access…'
                }
            />
        );
    }
    if (status !== 'installed') {
        return (
            <LiveSetupItem
                surface="desktop"
                description={installCopy(name)[status]}
                error={setup.error?.message}
            >
                <Button
                    size="sm"
                    variant="secondary"
                    aria-label={
                        status === 'available' ? 'Install Screen Relay' : 'Retry installation'
                    }
                    onPress={() => setup.mutate({ computerId, serverId, action: 'install' })}
                >
                    {status === 'available' ? 'Install' : 'Retry'}
                </Button>
            </LiveSetupItem>
        );
    }
    if (computerUseNeedsGrant(readiness)) {
        return (
            <ComputerUsePermissions
                recheck={
                    <Button
                        isPending={setup.isPending}
                        onPress={() => setup.mutate({ computerId, serverId, action: 'check' })}
                    >
                        Check again
                    </Button>
                }
                computerId={computerId}
                serverId={serverId}
                deviceName={name}
                online
                readiness={readiness}
                openId={permission}
                onOpenChange={setPermission}
            >
                {(next, local) => (
                    <LiveSetupItem
                        surface="desktop"
                        description={
                            next.state === 'unknown'
                                ? 'Couldn’t verify screen permissions.'
                                : next.id === 'accessibility'
                                  ? 'Allow Haus Computer to control this Mac.'
                                  : 'Allow Haus Computer to record the screen.'
                        }
                        error={setup.error?.message}
                    >
                        <Button
                            size="sm"
                            variant="secondary"
                            onPress={() => setPermission(next.id)}
                        >
                            {local ? 'Open Settings' : 'View steps'}
                        </Button>
                    </LiveSetupItem>
                )}
            </ComputerUsePermissions>
        );
    }
    return (
        <LiveSetupItem surface="desktop" description="Includes other apps and notifications.">
            <LiveReady />
        </LiveSetupItem>
    );
}
