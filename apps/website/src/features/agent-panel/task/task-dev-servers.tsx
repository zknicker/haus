import type { TaskDetail } from '@haus/api';
import { Button, Tooltip } from '@heroui/react';
import { Globe02Icon, StopCircleIcon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { Icon } from '../../../components/ui/icon.tsx';
import { TooltipGroupContent } from '../../../components/ui/tooltip-group.tsx';
import { useDevServers } from '../../../hooks/dev-servers/use-dev-servers.ts';
import { useStopDevServer } from '../../../hooks/dev-servers/use-stop-dev-server.ts';
import {
    CaptainListGroup,
    CaptainListRow,
    CaptainListRows,
    useCaptainListCollapse,
} from '../captain-list.tsx';

export function TaskDevServers({
    onOpen,
    task: { id: taskId, serverId },
}: {
    onOpen: (port: number) => void;
    task: Pick<TaskDetail, 'id' | 'serverId'>;
}) {
    const collapse = useCaptainListCollapse();
    const { canOpen = false, ports = [] } = useDevServers({ serverId, taskId }) ?? {};
    if (ports.length === 0) {
        return null;
    }
    return (
        <CaptainListGroup collapse={collapse} count={ports.length} title="Dev servers">
            <CaptainListRows
                label="Dev servers"
                onAction={canOpen ? (id) => onOpen(Number(id)) : undefined}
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
