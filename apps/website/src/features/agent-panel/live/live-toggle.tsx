import { Button, Tooltip } from '@heroui/react';
import { ComputerIcon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../../components/ui/icon.tsx';
import { TooltipGroupContent } from '../../../components/ui/tooltip-group.tsx';
import { setLiveOpen, useLivePanel } from './live-state.ts';

export function LiveToggle({ panelKey }: { panelKey: string }) {
    const panel = useLivePanel(panelKey);
    if (!panel) {
        return null;
    }
    const { opened, target } = panel;
    const label = opened
        ? 'Hide live view'
        : target.phase === 'request'
          ? 'Take over on ' + target.name
          : 'View live on ' + target.name;
    return (
        <Tooltip>
            <Button
                aria-label={label}
                aria-pressed={opened}
                isIconOnly
                onPress={() => setLiveOpen(panelKey, !opened)}
                size="sm"
                variant="ghost"
            >
                <Icon aria-hidden="true" icon={ComputerIcon} size={16} />
                {target.phase === 'idle' ? null : (
                    <span
                        className={
                            target.phase === 'request'
                                ? 'bg-warning absolute right-1 bottom-1 size-1.5 rounded-full'
                                : 'bg-success absolute right-1 bottom-1 size-1.5 rounded-full'
                        }
                    />
                )}
            </Button>
            <TooltipGroupContent>{label}</TooltipGroupContent>
        </Tooltip>
    );
}

export function LiveRequest({ panelKey, serverId }: { panelKey: string; serverId: string }) {
    const panel = useLivePanel(panelKey);
    if (
        !panel ||
        panel.target.serverId !== serverId ||
        panel.opened ||
        panel.target.phase !== 'request'
    ) {
        return null;
    }
    return (
        <div className="chat-composer-dock">
            <div
                className="bg-surface flex items-center gap-2 rounded-xl p-2 text-sm"
                role="status"
            >
                <Icon aria-hidden="true" icon={ComputerIcon} size={16} />
                <span className="flex-1">Waiting for you on {panel.target.name}</span>
                <Button onPress={() => setLiveOpen(panel.key, true)} size="sm">
                    Open Live
                </Button>
            </div>
        </div>
    );
}
