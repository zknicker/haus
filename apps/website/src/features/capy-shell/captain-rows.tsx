import { Sidebar } from '@heroui-pro/react';
import { mergeRefs } from '@react-aria/utils';
import * as React from 'react';
import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import { LoadingMark } from '../../components/ui/loading-mark.tsx';
import { showCaptainPanel } from '../../hooks/agents/use-open-captain.ts';
import { usePreloadAgentRecord } from '../../hooks/members/use-preload-agent-profile.ts';
import { usePreloadChat } from '../../hooks/servers/use-preload-chat.ts';
import { useSidebarNavigate } from '../../hooks/shell/sidebar-navigate.tsx';
import { usePressNavigationWith } from '../../hooks/shell/use-press-navigation.ts';
import { cn } from '../../lib/utils.ts';
import { captainChatRoute } from '../agent-panel/captain-chat-route.ts';
import { DmNavigationContextMenu } from '../shell/dm-navigation-context-menu.tsx';
import { CaptainFolderSubmenu } from './captain-folder-menu.tsx';
import { useCaptainTile } from './use-capy-sidebar-rows.ts';

export const CaptainNavigationRow = React.memo(function CaptainNavigationRow({
    agentId,
    isCurrent,
    isPinned = false,
    onSetPinned,
    serverId,
    slug,
}: {
    agentId: string;
    isCurrent: boolean;
    isPinned?: boolean;
    onSetPinned: (agentId: string, pinned: boolean) => void;
    serverId: string;
    slug: string;
}) {
    const tile = useCaptainTile(serverId, agentId);
    const { focusRef, preload: preloadChat } = usePreloadChat(
        serverId,
        tile?.dmChatId ?? undefined
    );
    const preloadAgent = usePreloadAgentRecord(serverId, agentId);
    const href = captainChatRoute(slug, agentId);
    const pressRef = usePressNavigationWith(useSidebarNavigate(), href, () => {
        preloadChat();
        preloadAgent();
        showCaptainPanel(agentId);
    });
    const rowRef = React.useMemo(
        () => mergeRefs<HTMLDivElement>(focusRef, pressRef),
        [focusRef, pressRef]
    );
    if (!tile) {
        return null;
    }
    return (
        <Sidebar.MenuItem
            href={href}
            id={agentId}
            isCurrent={isCurrent}
            onAction={() => showCaptainPanel(agentId)}
            onHoverStart={() => {
                preloadChat();
                preloadAgent();
            }}
            ref={rowRef}
            textValue={tile.name}
        >
            <DmNavigationContextMenu
                agentId={agentId}
                chatId={tile.dmChatId}
                chatName={tile.name}
                href={href}
                moveMenu={<CaptainFolderSubmenu agentId={agentId} />}
                pin={{
                    pinned: isPinned,
                    setPinned: (pinned) => onSetPinned(agentId, pinned),
                }}
            >
                <Sidebar.MenuIcon>
                    <EntityAvatar name={tile.name} size={24} src={tile.avatarUrl} />
                </Sidebar.MenuIcon>
                <Sidebar.MenuItemContent>
                    <Sidebar.MenuLabel
                        className={cn(tile.unreadCount > 0 && 'text-foreground font-semibold')}
                    >
                        {tile.name}
                    </Sidebar.MenuLabel>
                    {tile.presence === 'working' ? (
                        <Sidebar.MenuChip>
                            <LoadingMark aria-label="Working" />
                        </Sidebar.MenuChip>
                    ) : null}
                </Sidebar.MenuItemContent>
            </DmNavigationContextMenu>
        </Sidebar.MenuItem>
    );
});
