import type { LiveSurface } from '@haus/api';
import { Button, CloseButton, Tooltip } from '@heroui/react';
import { ComputerIcon } from '@hugeicons-pro/core-stroke-rounded';
import { useId } from 'react';
import { Icon } from '../../../components/ui/icon.tsx';
import { TooltipGroupContent } from '../../../components/ui/tooltip-group.tsx';
import { useComputers } from '../../../hooks/servers/use-computers.ts';
import { liveScreenReady } from '../../computers/computer-use-model.ts';
import type { LiveTarget } from './live-state.ts';

export function LiveCloseButton({ onClose }: { onClose: () => void }) {
    return (
        <Tooltip>
            <CloseButton aria-label="Close live view" onPress={onClose} />
            <TooltipGroupContent>Close live view</TooltipGroupContent>
        </Tooltip>
    );
}

export function DesktopAction({
    target,
    onView,
    onSetup,
    control = false,
}: {
    target: LiveTarget;
    control?: boolean;
    onView: () => void;
    onSetup: () => void;
}) {
    const description = useId();
    const computers = useComputers(target.serverId);
    const device = computers.data?.find((item) => item.id === target.computerId);
    const ready =
        device?.health !== 'offline' &&
        device?.computerUseEnabled &&
        liveScreenReady(device.reportedInventory?.computerUse);
    return (
        <div className="flex flex-1 flex-wrap items-center gap-x-2 gap-y-1">
            <Button
                aria-describedby={description}
                isDisabled={computers.isPending}
                size="sm"
                variant="secondary"
                onPress={ready ? onView : onSetup}
            >
                <Icon icon={ComputerIcon} size={16} />
                {ready || computers.isPending
                    ? control
                        ? 'Control entire screen'
                        : 'View entire screen'
                    : 'Set up Live'}
            </Button>
            <span id={description} className="text-muted text-sm">
                {ready || computers.isPending
                    ? 'Shows all apps and notifications.'
                    : 'Allow screen access on this Mac.'}
            </span>
        </div>
    );
}

export function ScreenStatus({
    control,
    ready,
    origin,
    surface,
    waiting,
}: {
    control: boolean;
    ready: boolean;
    origin: string;
    surface: LiveSurface;
    waiting: boolean;
}) {
    return ready ? (
        <div className="text-muted flex min-w-0 flex-wrap items-center gap-2 text-sm" role="status">
            <span className="bg-success size-1.5 shrink-0 rounded-full" />
            <span className="text-foreground break-all select-text" dir="ltr">
                {surface === 'desktop' ? 'Entire screen' : origin || 'Browser tab'}
            </span>
            {control ? (
                <span className="ms-auto">You have control · Agent input paused</span>
            ) : waiting ? (
                <span className="ms-auto">Waiting for you</span>
            ) : null}
        </div>
    ) : null;
}
