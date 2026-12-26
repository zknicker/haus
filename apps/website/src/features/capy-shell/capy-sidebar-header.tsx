import { Button, Description, Dropdown, Kbd, Label, Tooltip } from '@heroui/react';
import {
    Add01Icon,
    HashtagIcon,
    PencilEdit02Icon,
    Search01Icon,
    UserAdd01Icon,
    FolderAddIcon,
} from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import { isMacPlatform } from '../../hooks/browser/browser-shortcut-keys.ts';
import { useHasAgents } from '../../hooks/members/use-agents.ts';
import { useSidebarNavigate } from '../../hooks/shell/sidebar-navigate.tsx';
import { isElectronDesktopApp } from '../../lib/desktop-bridge.ts';
import { captainChatRoute } from '../agent-panel/captain-chat-route.ts';
import { ChannelCreateDialog } from '../chats/channel-create-dialog.tsx';
import { ProjectCreateDialog } from '../chats/project-create-dialog.tsx';
import { CreateAgentDialog } from '../members/create-agent-dialog.tsx';
import { serverChatRoute, settingsProjectRoute } from '../servers/server-routes.ts';
import { useCommandMenu } from '../shell/command-menu-provider.tsx';
import { newTaskShortcutText } from '../shortcuts/task-shortcuts.ts';
import { useStartTask } from './use-start-task.ts';

type Creatable = 'captain' | 'channel' | 'project';

export const CapySidebarHeader = React.memo(function CapySidebarHeader({
    canOperate,
    serverId,
    slug,
}: {
    canOperate: boolean;
    serverId: string;
    slug: string;
}) {
    const navigate = useSidebarNavigate();
    const [creating, setCreating] = React.useState<Creatable | null>(null);
    return (
        <div className="capy-sidebar-header">
            <SearchTrigger />
            <NewMenu
                canOperate={canOperate}
                onCreate={setCreating}
                serverId={serverId}
                slug={slug}
            />
            <CreateAgentDialog
                onCreated={(agentId) => {
                    setCreating(null);
                    navigate(captainChatRoute(slug, agentId));
                }}
                onOpenChange={(open) => setCreating(open ? 'captain' : null)}
                open={creating === 'captain'}
                serverId={serverId}
            />
            <ChannelCreateDialog
                onClose={() => setCreating(null)}
                onOpen={(chatId) => navigate(serverChatRoute(slug, chatId))}
                open={creating === 'channel'}
                serverId={serverId}
                slug={slug}
            />
            <ProjectCreateDialog
                onClose={() => setCreating(null)}
                onCreated={(projectId) => navigate(settingsProjectRoute(slug, projectId))}
                open={creating === 'project'}
                serverId={serverId}
            />
        </div>
    );
});

export function noCaptainReason(canOperate: boolean) {
    return canOperate
        ? 'New task needs a Captain. Add one from Home.'
        : 'New task needs a Captain. Ask an Owner or Admin to add one.';
}

function SearchTrigger() {
    const { open } = useCommandMenu();
    return (
        <Button
            aria-label="Search"
            className="capy-sidebar-search"
            data-shape="round"
            fullWidth
            onPress={open}
            size="sm"
            variant="tertiary"
        >
            <Icon aria-hidden="true" icon={Search01Icon} />
            <span className="capy-sidebar-search__label">Search</span>
            <Kbd>⌘K</Kbd>
        </Button>
    );
}

function NewMenu({
    canOperate,
    onCreate,
    serverId,
    slug,
}: {
    canOperate: boolean;
    onCreate: (kind: Creatable) => void;
    serverId: string;
    slug: string;
}) {
    const startTask = useStartTask(slug);
    const noCaptains = useHasAgents(serverId) === false;
    return (
        <Dropdown>
            <Tooltip>
                <Button aria-label="New" data-shape="round" isIconOnly size="sm" variant="tertiary">
                    <Icon aria-hidden="true" icon={Add01Icon} />
                </Button>
                <Tooltip.Content>New</Tooltip.Content>
            </Tooltip>
            <Dropdown.Popover placement="bottom end">
                <Dropdown.Menu
                    aria-label="New"
                    disabledKeys={noCaptains ? ['task'] : []}
                    onAction={(key) => {
                        if (key === 'task') {
                            startTask();
                        }
                        if (key === 'captain' || key === 'channel' || key === 'project') {
                            onCreate(key);
                        }
                    }}
                >
                    <Dropdown.Item id="task" textValue="New task">
                        <Icon aria-hidden="true" icon={PencilEdit02Icon} size={16} />
                        <Label>New task</Label>
                        {noCaptains ? (
                            <Description>{noCaptainReason(canOperate)}</Description>
                        ) : null}
                        <Kbd slot="keyboard">
                            {newTaskShortcutText({
                                isDesktop: isElectronDesktopApp(),
                                isMac: isMacPlatform(),
                            })}
                        </Kbd>
                    </Dropdown.Item>
                    {canOperate ? (
                        <Dropdown.Item id="captain" textValue="New Captain">
                            <Icon aria-hidden="true" icon={UserAdd01Icon} size={16} />
                            <Label>New Captain</Label>
                        </Dropdown.Item>
                    ) : null}
                    <Dropdown.Item id="channel" textValue="New channel">
                        <Icon aria-hidden="true" icon={HashtagIcon} size={16} />
                        <Label>New channel</Label>
                    </Dropdown.Item>
                    <Dropdown.Item id="project" textValue="New project">
                        <Icon aria-hidden="true" icon={FolderAddIcon} size={16} />
                        <Label>New project</Label>
                    </Dropdown.Item>
                </Dropdown.Menu>
            </Dropdown.Popover>
        </Dropdown>
    );
}
