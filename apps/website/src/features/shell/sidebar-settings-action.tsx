import { Sidebar } from '@heroui-pro/react';
import { ArrowLeft01Icon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';

/**
 * Escape hatch for sidebar pages that replace the chat navigation (settings,
 * tasks, members, computers): one quiet row back to the last-open chat.
 *
 * It leads those pages the way Inbox leads the chat navigation, taking the
 * same half-band offset so both land on one line whichever page is mounted.
 * The stock `Sidebar.Group` is what puts it on the same leading edge and width
 * as the settings rows it sits above.
 */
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
