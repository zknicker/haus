import { Button, Kbd, Tooltip } from '@heroui/react';
import { BrowserIcon, LayoutRightIcon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import { TooltipGroupContent } from '../../components/ui/tooltip-group.tsx';
import { getDesktopBridge } from '../../lib/desktop-bridge.ts';
import { setBrowserOpen, useBrowserOpen } from './live/live-state.ts';
import { LiveToggle } from './live/live-toggle.tsx';
import { type TaskPanelTask, useTaskPanel } from './task/use-task-panel.ts';
import { useCaptainPanel } from './use-captain-panel.ts';

export function CaptainPanelToggle({ panelKey }: { panelKey: string }) {
    const { open, toggle } = useCaptainPanel(panelKey);
    return <PanelToggle onToggle={toggle} open={open} panelKey={panelKey} />;
}

export function TaskPanelToggle({ task }: { task: TaskPanelTask & { agentId: string | null } }) {
    const { key, open, toggle } = useTaskPanel(task);
    return (
        <PanelToggle
            onToggle={toggle}
            open={open}
            panelKey={key}
            hasAgent={Boolean(task.agentId)}
        />
    );
}

function PanelToggle({
    onToggle,
    open,
    panelKey,
    hasAgent = true,
}: {
    hasAgent?: boolean;
    onToggle: () => void;
    open: boolean;
    panelKey: string;
}) {
    const browser = useBrowserOpen(panelKey);
    const label = open ? 'Hide panel' : 'Show panel';
    return (
        <>
            {hasAgent && getDesktopBridge()?.agentBrowser ? (
                <Tooltip>
                    <Button
                        isIconOnly
                        aria-label="Haus browser"
                        aria-pressed={browser}
                        size="sm"
                        variant="ghost"
                        onPress={() => setBrowserOpen(panelKey, !browser)}
                    >
                        <Icon icon={BrowserIcon} size={16} />
                    </Button>
                    <TooltipGroupContent>
                        {browser ? 'Close Haus browser' : 'Browse together in Haus'}
                    </TooltipGroupContent>
                </Tooltip>
            ) : null}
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
                    <Icon aria-hidden="true" icon={LayoutRightIcon} size={20} />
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
