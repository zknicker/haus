import type { TaskDetail } from '@haus/api';
import { Button, Tooltip } from '@heroui/react';
import { Globe02Icon, StopCircleIcon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { Icon } from '../../../components/ui/icon.tsx';
import { TooltipGroupContent } from '../../../components/ui/tooltip-group.tsx';
import { useDevServers } from '../../../hooks/dev-servers/use-dev-servers.ts';
import { useStopDevServer } from '../../../hooks/dev-servers/use-stop-dev-server.ts';
import { useLocalComputerId } from '../../../hooks/repos/use-local-computer-id.ts';
import { openExternalLink } from '../../../lib/open-external-link.ts';
import {
    CaptainListGroup,
    CaptainListRow,
    CaptainListRows,
    useCaptainListCollapse,
} from '../captain-list.tsx';
import { DevServerViewer } from '../live/dev-server-viewer.tsx';

export function TaskDevServers({
    task: { agentId, id: taskId, serverId },
}: {
    task: Pick<TaskDetail, 'agentId' | 'id' | 'serverId'>;
}) {
    const collapse = useCaptainListCollapse();
    const localComputerId = useLocalComputerId(serverId);
    const servers = useDevServers({ serverId, taskId });
    const [viewed, setViewed] = React.useState<number | null>(null);
    const { canOpen = false, computerId = null, ports = [] } = servers ?? {};
    const open = (port: number) => {
        if (computerId === localComputerId) {
            void openExternalLink(`http://localhost:${port}`);
        } else {
            setViewed(port);
        }
    };
    return (
        <>
            {ports.length > 0 ? (
                <CaptainListGroup collapse={collapse} count={ports.length} title="Dev servers">
                    <CaptainListRows
                        label="Dev servers"
                        onAction={canOpen ? (id) => open(Number(id)) : undefined}
                    >
                        {ports.map((port) => (
                            <CaptainListRow
                                age={null}
                                control={<StopDevServer port={port} task={{ serverId, taskId }} />}
                                glyph={<Icon aria-hidden="true" icon={Globe02Icon} size={14} />}
                                id={String(port)}
                                key={port}
                                textValue={`localhost:${port}`}
                                title={`localhost:${port}`}
                            />
                        ))}
                    </CaptainListRows>
                </CaptainListGroup>
            ) : null}
            {viewed !== null && agentId && computerId ? (
                <DevServerViewer
                    onClose={() => setViewed(null)}
                    page={{ agentId, computerId, port: viewed, serverId }}
                />
            ) : null}
        </>
    );
}

function StopDevServer({
    port,
    task,
}: {
    port: number;
    task: { serverId: string; taskId: string };
}) {
    const stop = useStopDevServer(task);
    const [stopping, setStopping] = React.useState(false);
    return (
        <Tooltip>
            <Button
                aria-label={`Stop localhost:${port}`}
                isIconOnly
                isPending={stopping}
                onPress={() => {
                    setStopping(true);
                    stop(port, () => setStopping(false));
                }}
                size="sm"
                variant="ghost"
            >
                <Icon aria-hidden="true" icon={StopCircleIcon} size={16} />
            </Button>
            <TooltipGroupContent>Stop</TooltipGroupContent>
        </Tooltip>
    );
}
