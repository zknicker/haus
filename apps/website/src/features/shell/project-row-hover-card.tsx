import type * as React from 'react';
import type { ChatNavigationEntry } from '../../hooks/servers/use-chats.ts';
import { LiveChannelHoverCardContent } from '../mentions/channel-hover-card.tsx';
import { SidebarHoverCard } from './sidebar-hover-card.tsx';

export function ProjectRowHoverCard({
    chat,
    children,
    name,
}: {
    chat: ChatNavigationEntry;
    children: React.ReactNode;
    name: string;
}) {
    if (chat.kind !== 'channel') {
        return children;
    }
    return (
        <SidebarHoverCard
            className="w-fit max-w-72"
            content={
                <LiveChannelHoverCardContent
                    appearance={{
                        channelAppearance: { color: chat.color, icon: chat.icon },
                        icon: 'chat',
                    }}
                    chatId={chat.id}
                    displayLabel={name}
                    serverId={chat.serverId}
                />
            }
            label={name}
            triggerClassName="flex min-w-0 flex-1 items-center gap-3"
        >
            {children}
        </SidebarHoverCard>
    );
}
