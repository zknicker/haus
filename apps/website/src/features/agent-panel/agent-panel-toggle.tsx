import { Button, Kbd, Tooltip } from '@heroui/react';
import { SidebarRightIcon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import { TooltipGroupContent } from '../../components/ui/tooltip-group.tsx';
import { toggleAgentPanel, useAgentPanelState } from './agent-panel-store.ts';
import { LiveToggle } from './live/live-toggle.tsx';
export function AgentPanelToggle({ panelKey }: { panelKey: string }) {
    const { open } = useAgentPanelState(panelKey);
    const label = open ? 'Hide panel' : 'Show panel';
    return (
        <>
            <LiveToggle panelKey={panelKey} />
            <Tooltip>
                <Button
                    aria-label={label}
                    aria-pressed={open}
                    isIconOnly
                    onPress={() => toggleAgentPanel(panelKey)}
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
