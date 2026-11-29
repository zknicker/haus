import { ItemCardGroup } from '@heroui-pro/react';
import { Separator } from '@heroui/react';
import { useLocation } from 'react-router-dom';
import { useComputers } from '../../hooks/servers/use-computers.ts';
import { supportsComputerUse } from './computer-use-model.ts';
import { ComputerUseStop } from './computer-use-stop.tsx';
import { ComputerUseRow, SharedAccessRow } from './device-access-rows.tsx';
import { computerLabel } from './presentation.ts';

const accessSectionId = 'access';

export function ComputerAccessSection({
    computerId,
    serverId,
}: {
    computerId: string;
    serverId: string;
}) {
    const computers = useComputers(serverId);
    const computer = computers.data?.find((candidate) => candidate.id === computerId);
    const location = useLocation();
    if (!computer) {
        return null;
    }
    const computerUse = supportsComputerUse(computer);

    return (
        <section
            id={accessSectionId}
            ref={location.hash === `#${accessSectionId}` ? scrollIntoView : undefined}
        >
            <ItemCardGroup variant="transparent">
                <ItemCardGroup.Header>
                    <ItemCardGroup.Title>Access</ItemCardGroup.Title>
                </ItemCardGroup.Header>
                {computerUse ? (
                    <ComputerUseStop
                        computerId={computerId}
                        deviceName={computerLabel(computer)}
                        serverId={serverId}
                    />
                ) : null}
                <ItemCardGroup>
                    <SharedAccessRow
                        computer={computer}
                        deviceKind={computerUse ? 'Mac' : 'device'}
                        serverId={serverId}
                    />
                    {computerUse ? (
                        <>
                            <Separator />
                            <ComputerUseRow computer={computer} serverId={serverId} />
                        </>
                    ) : null}
                </ItemCardGroup>
            </ItemCardGroup>
        </section>
    );
}

function scrollIntoView(node: HTMLElement | null) {
    node?.scrollIntoView({ block: 'start' });
}
