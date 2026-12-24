import { Sidebar } from '@heroui-pro/react';
import { mergeRefs } from '@react-aria/utils';
import * as React from 'react';
import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import { showCaptainPanel } from '../../hooks/agents/use-open-captain.ts';
import { usePreloadAgentRecord } from '../../hooks/members/use-preload-agent-profile.ts';
import { usePreloadChat } from '../../hooks/servers/use-preload-chat.ts';
import { useSidebarNavigate } from '../../hooks/shell/sidebar-navigate.tsx';
import { usePressNavigationWith } from '../../hooks/shell/use-press-navigation.ts';
import { cn } from '../../lib/utils.ts';
import { captainChatRoute } from '../agent-panel/captain-chat-route.ts';
import { DmNavigationContextMenu } from '../shell/dm-navigation-context-menu.tsx';
import { RowStatus } from '../shell/row-status.tsx';
import { useSortableSidebarRow } from '../shell/use-sortable-sidebar-row.ts';
import { CaptainFolderSubmenu } from './captain-folder-menu.tsx';
import { CaptainRowHoverCard } from './captain-row-hover-card.tsx';
import type { CaptainRow } from './sidebar-model.ts';
import { useCaptainRow } from './use-capy-sidebar-rows.ts';
import { WorkingBuddy } from './working-buddy.tsx';

export const CaptainNavigationRow = React.memo(function CaptainNavigationRow({
    agentId,
    isCurrent,
    serverId,
    slug,
}: {
    agentId: string;
    isCurrent: boolean;
    serverId: string;
    slug: string;
}) {
    const captain = useCaptainRow(serverId, agentId);
    const sortable = useSortableSidebarRow(agentId, captain?.name ?? '');
    const { focusRef, preload: preloadChat } = usePreloadChat(
        serverId,
        captain?.dmChatId ?? undefined
    );
    const preloadAgent = usePreloadAgentRecord(serverId, agentId);
    const href = captainChatRoute(slug, agentId);
    const pressRef = usePressNavigationWith(useSidebarNavigate(), href, () => {
        preloadChat();
        preloadAgent();
        showCaptainPanel(agentId);
    });
    const sortableRef = sortable.ref;
    const rowRef = React.useMemo(
        () => mergeRefs<HTMLDivElement>(sortableRef, focusRef, pressRef),
        [focusRef, pressRef, sortableRef]
    );
    if (!captain) {
        return null;
    }
    return (
        <Sidebar.MenuItem
            aria-describedby={sortable.ariaDescribedBy}
            className={sortable.className}
            href={href}
            id={agentId}
            isCurrent={isCurrent}
            onAction={() => showCaptainPanel(agentId)}
            onHoverStart={() => {
                preloadChat();
                preloadAgent();
            }}
            ref={rowRef}
            style={sortable.style}
            textValue={captain.name}
        >
            <DmNavigationContextMenu
                agentId={agentId}
                chatId={captain.dmChatId}
                chatName={captain.name}
                href={href}
                moveMenu={<CaptainFolderSubmenu agentId={agentId} />}
            >
                <CaptainRowHoverCard agentId={agentId} agentName={captain.name} serverId={serverId}>
                    <CaptainRowContent captain={captain} serverId={serverId} />
                </CaptainRowHoverCard>
            </DmNavigationContextMenu>
        </Sidebar.MenuItem>
    );
});

export function DraggedCaptain({ agentId, serverId }: { agentId: string; serverId: string }) {
    const captain = useCaptainRow(serverId, agentId);
    return captain ? <CaptainRowContent captain={captain} serverId={serverId} /> : null;
}

function CaptainRowContent({ captain, serverId }: { captain: CaptainRow; serverId: string }) {
    return (
        <>
            <Sidebar.MenuIcon>
                <EntityAvatar name={captain.name} size={24} src={captain.avatarUrl} />
            </Sidebar.MenuIcon>
            <Sidebar.MenuItemContent>
                <Sidebar.MenuLabel
                    className={cn(captain.unreadCount > 0 && 'text-foreground font-semibold')}
                >
                    {captain.name}
                </Sidebar.MenuLabel>
                <RowStatus
                    unreadCount={captain.unreadCount}
                    working={
                        captain.working ? (
                            <WorkingBuddy
                                captainId={captain.agentId}
                                rowId={captain.agentId}
                                serverId={serverId}
                            />
                        ) : null
                    }
                />
            </Sidebar.MenuItemContent>
        </>
    );
}
