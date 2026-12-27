import type { Chat } from '@haus/api';
import { Button, Tooltip } from '@heroui/react';
import { Add01Icon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import { useChatListSelection, useChatNavigationEntry } from '../../hooks/servers/use-chats.ts';
import { useSidebarNavigate } from '../../hooks/shell/sidebar-navigate.tsx';
import { ChannelCreateDialog } from '../chats/channel-create-dialog.tsx';
import { serverChatRoute } from '../servers/server-routes.ts';
import { chatNavigationName } from '../shell/chat-navigation-name.ts';
import { ChatNavigationRow, ChatNavigationRowContent } from '../shell/chat-navigation-row.tsx';
import { RowIndicator } from '../shell/row-status.tsx';
import { SortableSidebarList } from '../shell/sortable-sidebar-list.tsx';
import { useSidebarOrder } from '../shell/use-sidebar-order.ts';
import { useSortableSidebarRow } from '../shell/use-sortable-sidebar-row.ts';
import { CapySection } from './capy-section.tsx';

export function SidebarChannels({
    channelIds,
    selectedChatId,
    serverId,
    slug,
}: {
    channelIds: readonly string[];
    selectedChatId: string | undefined;
    serverId: string;
    slug: string;
}) {
    const { orderedIds, saveOrder } = useSidebarOrder('channels', serverId, channelIds);
    return (
        <CapySection
            actions={<NewChannelButton serverId={serverId} slug={slug} />}
            id="channels"
            label="Channels"
            unread={<ChannelsUnread serverId={serverId} />}
        >
            {orderedIds.length > 0 ? (
                <SortableSidebarList
                    ids={orderedIds}
                    label="Channels"
                    noun="channel"
                    onReorder={saveOrder}
                    renderOverlay={(chatId) => (
                        <DraggedChannel chatId={chatId} serverId={serverId} />
                    )}
                >
                    {(chatId) => (
                        <SortableChannelRow
                            chatId={chatId}
                            isCurrent={chatId === selectedChatId}
                            key={chatId}
                            serverId={serverId}
                            slug={slug}
                        />
                    )}
                </SortableSidebarList>
            ) : null}
        </CapySection>
    );
}

function NewChannelButton({ serverId, slug }: { serverId: string; slug: string }) {
    const navigate = useSidebarNavigate();
    const [creating, setCreating] = React.useState(false);
    return (
        <>
            <Tooltip>
                <Button
                    aria-label="New channel"
                    className="capy-section-action"
                    data-resting
                    isIconOnly
                    onPress={() => setCreating(true)}
                    size="sm"
                    variant="ghost"
                >
                    <Icon aria-hidden="true" icon={Add01Icon} size={16} />
                </Button>
                <Tooltip.Content>New channel</Tooltip.Content>
            </Tooltip>
            <ChannelCreateDialog
                onClose={() => setCreating(false)}
                onOpen={(chatId) => navigate(serverChatRoute(slug, chatId))}
                open={creating}
                serverId={serverId}
                slug={slug}
            />
        </>
    );
}

function ChannelsUnread({ serverId }: { serverId: string }) {
    const count = useChatListSelection(serverId, channelsUnreadCount) ?? 0;
    return <RowIndicator unreadCount={count} />;
}

function channelsUnreadCount(chats: Chat[]) {
    return chats
        .filter((chat) => chat.kind === 'channel')
        .reduce((total, chat) => total + chat.unreadCount, 0);
}

const SortableChannelRow = React.memo(function SortableChannelRow({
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
    const name = chat ? chatNavigationName(chat, null) : '';
    const sortable = useSortableSidebarRow(chatId, name);
    if (!chat) {
        return null;
    }
    return (
        <ChatNavigationRow
            ariaDescribedBy={sortable.ariaDescribedBy}
            chat={chat}
            className={sortable.className}
            isCurrent={isCurrent}
            name={name}
            ref={sortable.ref}
            slug={slug}
            style={sortable.style}
        />
    );
});

function DraggedChannel({ chatId, serverId }: { chatId: string; serverId: string }) {
    const chat = useChatNavigationEntry(serverId, chatId);
    return chat ? (
        <ChatNavigationRowContent chat={chat} name={chatNavigationName(chat, null)} />
    ) : null;
}
