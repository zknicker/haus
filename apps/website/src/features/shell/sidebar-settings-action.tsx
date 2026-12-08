import { Sidebar } from '@heroui-pro/react';
import { ArrowLeft01Icon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';

export function SidebarBackToChatRow({
    onBack,
    route,
}: {
    onBack: (() => void) | null;
    route: string;
}) {
    return (
        <Sidebar.Group>
            <Sidebar.Menu aria-label="Back to chat">
                <Sidebar.MenuItem
                    aria-label="Back to chat"
                    href={onBack ? undefined : route}
                    id="back-to-chat"
                    onAction={onBack ?? undefined}
                    textValue="Settings"
                >
                    <Sidebar.MenuIcon>
                        <Icon aria-hidden="true" icon={ArrowLeft01Icon} />
                    </Sidebar.MenuIcon>
                    <Sidebar.MenuItemContent>
                        <Sidebar.MenuLabel>Settings</Sidebar.MenuLabel>
                    </Sidebar.MenuItemContent>
                </Sidebar.MenuItem>
            </Sidebar.Menu>
        </Sidebar.Group>
    );
}
