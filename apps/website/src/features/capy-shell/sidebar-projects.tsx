import { Sidebar } from '@heroui-pro/react';
import * as React from 'react';
import { useChatNavigationEntry } from '../../hooks/servers/use-chats.ts';
import { chatNavigationName } from '../shell/chat-navigation-name.ts';
import {
    ChatNavigationRow,
    ChatNavigationRowContent,
    ListedChatNavigationRow,
} from '../shell/chat-navigation-row.tsx';
import { SortableSidebarList } from '../shell/sortable-sidebar-list.tsx';
import { useSidebarOrder } from '../shell/use-sidebar-order.ts';
import { useSortableSidebarRow } from '../shell/use-sortable-sidebar-row.ts';

export function SidebarProjects({
    projectIds,
    selectedChatId,
    serverId,
    slug,
    teamRoomId,
}: {
    projectIds: readonly string[];
    selectedChatId: string | undefined;
    serverId: string;
    slug: string;
    teamRoomId: string | null;
}) {
    const { orderedIds, saveOrder } = useSidebarOrder('projects', serverId, projectIds);
    return (
        <section aria-label="Projects">
            {teamRoomId ? (
                <Sidebar.Menu aria-label="Team room">
                    <ListedChatNavigationRow
                        chatId={teamRoomId}
                        isCurrent={teamRoomId === selectedChatId}
                        serverId={serverId}
                        slug={slug}
                    />
                </Sidebar.Menu>
            ) : null}
            {orderedIds.length > 0 ? (
                <SortableSidebarList
                    ids={orderedIds}
                    label="Projects"
                    noun="project"
                    onReorder={saveOrder}
                    renderOverlay={(chatId) => (
                        <DraggedProject chatId={chatId} serverId={serverId} />
                    )}
                >
                    {(chatId) => (
                        <SortableProjectRow
                            chatId={chatId}
                            isCurrent={chatId === selectedChatId}
                            key={chatId}
                            serverId={serverId}
                            slug={slug}
                        />
                    )}
                </SortableSidebarList>
            ) : null}
        </section>
    );
}

const SortableProjectRow = React.memo(function SortableProjectRow({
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

function DraggedProject({ chatId, serverId }: { chatId: string; serverId: string }) {
    const chat = useChatNavigationEntry(serverId, chatId);
    return chat ? (
        <ChatNavigationRowContent chat={chat} name={chatNavigationName(chat, null)} />
    ) : null;
}
