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
import { CapySection } from './capy-section.tsx';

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
        <CapySection label="Projects">
            {teamRoomId ? (
                <TeamRoomMenu
                    chatId={teamRoomId}
                    isCurrent={teamRoomId === selectedChatId}
                    serverId={serverId}
                    slug={slug}
                />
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
        </CapySection>
    );
}

const TeamRoomMenu = React.memo(function TeamRoomMenu(
    row: React.ComponentProps<typeof ListedChatNavigationRow>
) {
    return (
        <Sidebar.Menu aria-label="Team room">
            <ListedChatNavigationRow {...row} />
        </Sidebar.Menu>
    );
});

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
