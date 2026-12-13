import { Sidebar } from '@heroui-pro/react';
import { mergeRefs } from '@react-aria/utils';
import * as React from 'react';
import { ChannelIconBox } from '../../components/chats/channel-icon-box.tsx';
import { type ChatNavigationEntry, useChatNavigationEntry } from '../../hooks/servers/use-chats.ts';
import { usePreloadChat } from '../../hooks/servers/use-preload-chat.ts';
import { useSidebarNavigate } from '../../hooks/shell/sidebar-navigate.tsx';
import { usePressNavigationWith } from '../../hooks/shell/use-press-navigation.ts';
import { cn } from '../../lib/utils.ts';
import { serverChatRoute } from '../servers/server-routes.ts';
import { ChatNavigationContextMenu } from './chat-navigation-context-menu.tsx';
import { chatNavigationName } from './chat-navigation-name.ts';
import { ProjectRowHoverCard } from './project-row-hover-card.tsx';
import { RowActivityTime } from './row-activity-time.tsx';

export const ChatNavigationRow = React.memo(function ChatNavigationRow({
    ariaDescribedBy,
    chat,
    className,
    isCurrent,
    name,
    ref,
    slug,
    style,
}: {
    ariaDescribedBy?: string;
    chat: ChatNavigationEntry;
    className?: string;
    isCurrent: boolean;
    name: string;
    ref?: React.Ref<HTMLDivElement>;
    slug: string;
    style?: React.CSSProperties;
}) {
    const { focusRef, preload } = usePreloadChat(chat.serverId, chat.id);
    const href = serverChatRoute(slug, chat.id);
    const pressRef = usePressNavigationWith(useSidebarNavigate(), href, preload);
    const rowRef = React.useMemo(
        () => mergeRefs<HTMLDivElement>(ref, focusRef, pressRef),
        [focusRef, pressRef, ref]
    );
    return (
        <Sidebar.MenuItem
            aria-describedby={ariaDescribedBy}
            className={className}
            href={href}
            id={chat.id}
            isCurrent={isCurrent}
            onHoverStart={preload}
            ref={rowRef}
            style={style}
            textValue={name}
        >
            <ChatNavigationContextMenu chat={chat} isCurrent={isCurrent} slug={slug}>
                <ProjectRowHoverCard chat={chat} name={name}>
                    <ChatNavigationRowContent chat={chat} name={name} />
                </ProjectRowHoverCard>
            </ChatNavigationContextMenu>
        </Sidebar.MenuItem>
    );
});

export const ListedChatNavigationRow = React.memo(function ListedChatNavigationRow({
    chatId,
    isCurrent,
    serverId,
    slug,
}: {
    chatId: string;
    isCurrent: boolean;
    serverId: string;
    slug: string;
}) {
    const chat = useChatNavigationEntry(serverId, chatId);
    if (!chat) {
        return null;
    }
    return (
        <ChatNavigationRow
            chat={chat}
            isCurrent={isCurrent}
            name={chatNavigationName(chat, null)}
            slug={slug}
        />
    );
});

export function ChatNavigationRowContent({
    chat,
    name,
}: {
    chat: ChatNavigationEntry;
    name: string;
}) {
    return (
        <>
            <Sidebar.MenuIcon>
                <ChannelIconBox color={chat.color} icon={chat.icon} size="sidebar" />
            </Sidebar.MenuIcon>
            <Sidebar.MenuItemContent>
                <Sidebar.MenuLabel
                    className={cn(
                        'ms-[2px]',
                        chat.unreadCount > 0 && 'text-foreground font-semibold'
                    )}
                >
                    {name}
                </Sidebar.MenuLabel>
                <RowActivityTime value={chat.lastActivityAt} />
            </Sidebar.MenuItemContent>
        </>
    );
}
