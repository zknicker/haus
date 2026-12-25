import { ContextMenu } from '@heroui-pro/react';
import { Dropdown, Label, Separator } from '@heroui/react';
import { ArrowUpRight01Icon } from '@hugeicons-pro/core-stroke-rounded';
import type * as React from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import { useDesktopPageOpeners } from '../../hooks/desktop-panes/use-desktop-page-openers.ts';
import { type ChatNavigationEntry, useListedChat } from '../../hooks/servers/use-chats.ts';
import { useSidebarNavigate } from '../../hooks/shell/sidebar-navigate.tsx';
import { ChannelContextMenuItems } from '../servers/chat/chat-context-menu-items.tsx';
import { type ChannelActions, useChannelActions } from '../servers/chat/use-channel-actions.tsx';
import { serverChatRoute, serverRoute, settingsProjectRoute } from '../servers/server-routes.ts';
import { DmNavigationContextMenu } from './dm-navigation-context-menu.tsx';
import { ElsewhereItems, runElsewhereItem, useElsewhereOpeners } from './open-elsewhere-items.tsx';
import { RowMoreActions } from './row-more-actions.tsx';

export function ChatNavigationContextMenu({
    chat,
    children,
    isCurrent,
    slug,
}: {
    chat: ChatNavigationEntry;
    children: React.ReactNode;
    isCurrent: boolean;
    slug: string;
}) {
    if (chat.kind === 'dm') {
        return (
            <DmNavigationContextMenu
                agentId={null}
                chatId={chat.id}
                chatName={chat.peerAgentDisplayName ?? 'DM'}
                href={serverChatRoute(slug, chat.id)}
            >
                {children}
            </DmNavigationContextMenu>
        );
    }
    return (
        <ChannelNavigationContextMenu
            chatId={chat.id}
            chatName={chat.name ?? 'project'}
            isCurrent={isCurrent}
            serverId={chat.serverId}
            slug={slug}
        >
            {children}
        </ChannelNavigationContextMenu>
    );
}

function ChannelNavigationContextMenu({
    chatId,
    chatName,
    children,
    isCurrent,
    serverId,
    slug,
}: {
    chatId: string;
    chatName: string;
    children: React.ReactNode;
    isCurrent: boolean;
    serverId: string;
    slug: string;
}) {
    const navigate = useSidebarNavigate();
    const openers = useDesktopPageOpeners();
    const actions = useChannelActions({
        onDeleted: isCurrent ? () => navigate(serverRoute(slug), { replace: true }) : undefined,
        openFiles: openers?.openFiles,
        openSettings: (projectId) => navigate(settingsProjectRoute(slug, projectId)),
        slug,
    });

    return (
        <>
            <ContextMenu>
                <ContextMenu.Trigger className="flex min-w-0 flex-1 items-center gap-3">
                    {children}
                </ContextMenu.Trigger>
                <ContextMenu.Popover>
                    <ChannelRowMenu
                        actions={actions}
                        chatId={chatId}
                        serverId={serverId}
                        slug={slug}
                        variant="context"
                    />
                </ContextMenu.Popover>
            </ContextMenu>
            <RowMoreActions
                label={chatName}
                menu={
                    <ChannelRowMenu
                        actions={actions}
                        chatId={chatId}
                        serverId={serverId}
                        slug={slug}
                        variant="dropdown"
                    />
                }
            />
            {actions.dialogs}
        </>
    );
}

function ChannelRowMenu({
    actions,
    chatId,
    serverId,
    slug,
    variant,
}: {
    actions: ChannelActions;
    chatId: string;
    serverId: string;
    slug: string;
    variant: 'context' | 'dropdown';
}) {
    const navigate = useSidebarNavigate();
    const elsewhere = useElsewhereOpeners();
    const chat = useListedChat(serverId, chatId);
    if (!chat) {
        return null;
    }
    const chatName = chat.name ?? 'channel';
    const onAction = (key: React.Key) => {
        const path = serverChatRoute(slug, chat.id);
        if (key === 'open') {
            navigate(path);
            return;
        }
        if (!runElsewhereItem(elsewhere, key, path)) {
            actions.run(chat, key);
        }
    };

    const Menu = variant === 'context' ? ContextMenu.Menu : Dropdown.Menu;

    return (
        <Menu aria-label={`${chatName} actions`} onAction={onAction}>
            <ContextMenu.Item id="open" textValue={`Open ${chatName}`}>
                <Icon aria-hidden="true" icon={ArrowUpRight01Icon} size={16} />
                <Label>Open project</Label>
            </ContextMenu.Item>
            {elsewhere ? <ElsewhereItems /> : null}
            <Separator />
            <ChannelContextMenuItems actions={actions} chat={chat} />
        </Menu>
    );
}
