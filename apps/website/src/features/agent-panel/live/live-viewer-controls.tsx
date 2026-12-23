import type { LiveSurface } from '@haus/api';
import { Button, CloseButton, Tooltip } from '@heroui/react';
import { TooltipGroupContent } from '../../../components/ui/tooltip-group.tsx';

export function LiveCloseButton({ onClose }: { onClose: () => void }) {
    return (
        <Tooltip>
            <CloseButton aria-label="Close live view" onPress={onClose} />
            <TooltipGroupContent>Close live view</TooltipGroupContent>
        </Tooltip>
    );
}

export function ControlFooter({
    canSwitch,
    onSwitch,
}: {
    canSwitch: boolean;
    onSwitch: () => void;
}) {
    return (
        <>
            {canSwitch ? (
                <Button size="sm" variant="ghost" onPress={onSwitch}>
                    View entire screen
                </Button>
            ) : null}
            <span className="text-muted hidden text-sm pointer-fine:inline">
                Shift + Esc to give back control
            </span>
        </>
    );
}

export function ScreenStatus({
    control,
    ready,
    origin,
    surface,
}: {
    control: boolean;
    ready: boolean;
    origin: string;
    surface: LiveSurface;
}) {
    return ready ? (
        <div className="text-muted flex min-w-0 flex-wrap items-center gap-2 text-sm" role="status">
            <span className="bg-success size-1.5 shrink-0 rounded-full" />
            {control
                ? 'You have control · Agent input paused'
                : surface === 'desktop'
                  ? 'Entire screen'
                  : origin
                    ? null
                    : 'Browser tab'}
            {origin ? (
                <span className="text-foreground break-all select-text" dir="ltr">
                    {origin}
                </span>
            ) : null}
        </div>
    ) : null;
}
