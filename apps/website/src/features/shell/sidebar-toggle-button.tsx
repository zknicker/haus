import { Button, Kbd, Tooltip } from '@heroui/react';
import { SidebarLeftIcon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import { TooltipGroupContent } from '../../components/ui/tooltip-group.tsx';
import { setAppSidebarOpen, useAppSidebarOpen } from '../../hooks/shell/use-app-sidebar-open.ts';

export function SidebarToggleButton() {
    const open = useAppSidebarOpen();
    const label = open ? 'Hide sidebar' : 'Show sidebar';
    return (
        <Tooltip>
            <Button
                aria-label={label}
                isIconOnly
                onPress={() => setAppSidebarOpen(!open)}
                size="sm"
                variant="ghost"
            >
                <Icon aria-hidden="true" icon={SidebarLeftIcon} size={16} />
            </Button>
            <TooltipGroupContent>
                {label}
                <Kbd>⌃⌘S</Kbd>
            </TooltipGroupContent>
        </Tooltip>
    );
}
