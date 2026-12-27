import { Sidebar } from '@heroui-pro/react';
import { mergeRefs } from '@react-aria/utils';
import * as React from 'react';
import { ChannelIconBox } from '../../components/chats/channel-icon-box.tsx';
import type { ChatNavigationEntry } from '../../hooks/servers/use-chats.ts';
import { usePreloadChat } from '../../hooks/servers/use-preload-chat.ts';
import { useSidebarNavigate } from '../../hooks/shell/sidebar-navigate.tsx';
import { usePressNavigationWith } from '../../hooks/shell/use-press-navigation.ts';
import { serverChatRoute } from '../servers/server-routes.ts';
import { ChannelRowHoverCard } from './channel-row-hover-card.tsx';
import { ChatNavigationContextMenu } from './chat-navigation-context-menu.tsx';
import { RowStatus } from './row-status.tsx';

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
                <ChannelRowHoverCard chat={chat} name={name}>
                    <ChatNavigationRowContent chat={chat} name={name} />
                </ChannelRowHoverCard>
            </ChatNavigationContextMenu>
        </Sidebar.MenuItem>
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
                <ChannelIconBox size="sidebar" />
            </Sidebar.MenuIcon>
            <Sidebar.MenuItemContent>
                <Sidebar.MenuLabel
                    className={chat.unreadCount > 0 ? 'text-foreground font-semibold' : undefined}
                >
                    {name}
                </Sidebar.MenuLabel>
                <RowStatus unreadCount={chat.unreadCount} />
            </Sidebar.MenuItemContent>
        </>
    );
}
