import type { Chat } from '@haus/api';
import { ContextMenu } from '@heroui-pro/react';
import { Button, Dropdown, Tooltip } from '@heroui/react';
import { MoreHorizontalIcon } from '@hugeicons-pro/core-stroke-rounded';
import { useNavigate } from 'react-router-dom';
import { Icon } from '../../../components/ui/icon.tsx';
import type { ServerDetail } from '../../../lib/haus-server.tsx';
import { serverRoute } from '../server-routes.ts';
import { ChannelActionsMenu } from './channel-actions-menu.tsx';
import { ChannelContextMenuItems } from './chat-context-menu-items.tsx';
import { useChannelActions } from './use-channel-actions.tsx';

export function ChannelActions({
    chat,
    chatName,
    onOpenFiles,
    server,
}: {
    chat: Chat;
    chatName: string;
    onOpenFiles: () => void;
    server: ServerDetail;
}) {
    const navigate = useNavigate();
    const actions = useChannelActions({
        onDeleted: () => navigate(serverRoute(server.slug), { replace: true }),
        openFiles: onOpenFiles,
        slug: server.slug,
    });

    return (
        <>
            <ContextMenu>
                <ContextMenu.Trigger className="min-w-0">
                    <Dropdown>
                        <Tooltip>
                            <Button
                                aria-label={`${chatName} — channel actions`}
                                isIconOnly
                                size="sm"
                                variant="ghost"
                            >
                                <Icon aria-hidden="true" icon={MoreHorizontalIcon} size={16} />
                            </Button>
                            <Tooltip.Content>Channel actions</Tooltip.Content>
                        </Tooltip>
                        <Dropdown.Popover placement="bottom end">
                            <ChannelActionsMenu actions={actions} chat={chat} />
                        </Dropdown.Popover>
                    </Dropdown>
                </ContextMenu.Trigger>
                <ContextMenu.Popover>
                    <ContextMenu.Menu onAction={(key) => actions.run(chat, key)}>
                        <ChannelContextMenuItems actions={actions} chat={chat} />
                    </ContextMenu.Menu>
                </ContextMenu.Popover>
            </ContextMenu>
            {actions.dialogs}
        </>
    );
}
