import { Button, Kbd, Tooltip } from '@heroui/react';
import { SidebarRightIcon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import { TooltipGroupContent } from '../../components/ui/tooltip-group.tsx';
import { LiveToggle } from './live/live-toggle.tsx';
import { type TaskPanelTask, useTaskPanel } from './task/use-task-panel.ts';
import { useCaptainPanel } from './use-captain-panel.ts';

export function CaptainPanelToggle({ panelKey }: { panelKey: string }) {
    const { open, toggle } = useCaptainPanel(panelKey);
    return <PanelToggle onToggle={toggle} open={open} panelKey={panelKey} />;
}

export function TaskPanelToggle({ task }: { task: TaskPanelTask }) {
    const { key, open, toggle } = useTaskPanel(task);
    return <PanelToggle onToggle={toggle} open={open} panelKey={key} />;
}

function PanelToggle({
    onToggle,
    open,
    panelKey,
}: {
    onToggle: () => void;
    open: boolean;
    panelKey: string;
}) {
    const label = open ? 'Hide panel' : 'Show panel';
    return (
        <>
            <LiveToggle panelKey={panelKey} />
            <Tooltip>
                <Button
                    aria-label={label}
                    aria-pressed={open}
                    isIconOnly
                    onPress={onToggle}
                    size="sm"
                    variant="ghost"
                >
                    <Icon aria-hidden="true" icon={SidebarRightIcon} size={16} />
                </Button>
                <TooltipGroupContent>
                    {label}
                    <Kbd>
                        <Kbd.Abbr keyValue="command" />
                        <Kbd.Content>.</Kbd.Content>
                    </Kbd>
                </TooltipGroupContent>
            </Tooltip>
        </>
    );
}
