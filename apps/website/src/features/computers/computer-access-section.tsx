import { ItemCardGroup } from '@heroui-pro/react';
import { Separator } from '@heroui/react';
import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useComputers } from '../../hooks/servers/use-computers.ts';
import { SettingsInfo } from '../settings/layout/settings-row-title.tsx';
import {
    supportsComputerUse,
    missingComputerUsePermission,
    type ComputerUsePermission,
} from './computer-use-model.ts';
import { ComputerUsePermissions } from './computer-use-permissions.tsx';
import { ComputerUseStop } from './computer-use-stop.tsx';
import { ComputerUseRow, SharedAccessRow } from './device-access-rows.tsx';
import { LiveSetupRow } from './live-setup-dialog.tsx';
import { computerLabel } from './presentation.ts';

const accessSectionId = 'access';

export function ComputerAccessSection({
    computerId,
    serverId,
}: {
    computerId: string;
    serverId: string;
}) {
    const [setup, setSetup] = useState<ComputerUsePermission['id'] | null>(null);
    const computers = useComputers(serverId);
    const computer = computers.data?.find((candidate) => candidate.id === computerId);
    const location = useLocation();
    if (setup && !computer?.computerUseEnabled) {
        setSetup(null);
    }
    if (!computer) {
        return null;
    }
    const computerUse = supportsComputerUse(computer);
    const delay = computer.reportedInventory?.computerUse?.passwordDelaySeconds;

    return (
        <section
            id={accessSectionId}
            className="flex flex-col gap-5"
            ref={location.hash === `#${accessSectionId}` ? scrollIntoView : undefined}
        >
            <ItemCardGroup variant="transparent">
                <ItemCardGroup.Header>
                    <ItemCardGroup.Title>Captain access</ItemCardGroup.Title>
                </ItemCardGroup.Header>
                <ItemCardGroup>
                    <SharedAccessRow
                        computer={computer}
                        deviceKind={computerUse ? 'Mac' : 'device'}
                        serverId={serverId}
                    />
                </ItemCardGroup>
            </ItemCardGroup>
            {computerUse || computer.canEnableComputerUse ? (
                <div className="flex flex-col gap-3">
                    <ItemCardGroup variant="transparent">
                        <ItemCardGroup.Header>
                            <div className="flex items-center gap-0.5">
                                <ItemCardGroup.Title>Screen &amp; input</ItemCardGroup.Title>
                                {delay !== undefined ? <LockScreenInfo seconds={delay} /> : null}
                            </div>
                        </ItemCardGroup.Header>
                        {computerUse ? (
                            <ComputerUseStop
                                computerId={computerId}
                                deviceName={computerLabel(computer)}
                                serverId={serverId}
                            />
                        ) : null}
                        <ItemCardGroup>
                            {computer.canEnableComputerUse ? (
                                <LiveSetupRow computerId={computerId} serverId={serverId} />
                            ) : null}
                            {computerUse && computer.canEnableComputerUse ? <Separator /> : null}
                            {computerUse ? (
                                <ComputerUseRow
                                    computer={computer}
                                    serverId={serverId}
                                    onEnabled={() => {
                                        if (computer.health !== 'offline') {
                                            setSetup(
                                                missingComputerUsePermission(
                                                    computer.reportedInventory?.computerUse
                                                )?.id ?? null
                                            );
                                        }
                                    }}
                                />
                            ) : null}
                        </ItemCardGroup>
                    </ItemCardGroup>
                    {computer.computerUseEnabled ? (
                        <ComputerUsePermissions
                            online={computer.health !== 'offline'}
                            computerId={computerId}
                            serverId={serverId}
                            deviceName={computerLabel(computer)}
                            readiness={computer.reportedInventory?.computerUse}
                            openId={setup}
                            onOpenChange={setSetup}
                        />
                    ) : null}
                </div>
            ) : null}
        </section>
    );
}

function scrollIntoView(node: HTMLElement | null) {
    node?.scrollIntoView({ block: 'start' });
}

function LockScreenInfo({ seconds }: { seconds: number }) {
    const delay =
        seconds === 0
            ? 'immediately'
            : seconds % 60 === 0
              ? 'after ' + seconds / 60 + (seconds === 60 ? ' minute' : ' minutes')
              : 'after ' + seconds + (seconds === 1 ? ' second' : ' seconds');
    return (
        <SettingsInfo label="Lock Screen details">
            <span className="block max-w-64">
                When the display sleeps or the screen saver starts, this Mac requires a password{' '}
                {delay}. Ending Screen Sharing can also lock it. Review System Settings → Lock
                Screen → Require password.
            </span>
        </SettingsInfo>
    );
}
