import { Sidebar } from '@heroui-pro/react';
import { Badge } from '@heroui/react';
import * as React from 'react';
import { Link } from 'react-aria-components';
import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import { LoadingMark } from '../../components/ui/loading-mark.tsx';
import { showCaptainPanel } from '../../hooks/agents/use-open-captain.ts';
import { useSetAgentPinned, useUnpinnedAgentIds } from '../../hooks/members/use-agent-pins.ts';
import { useCaptainFolders } from '../../hooks/members/use-captain-folders.ts';
import { usePreloadAgentHoverCard } from '../../hooks/members/use-preload-agent-hover-card.ts';
import { usePreloadAgentRecord } from '../../hooks/members/use-preload-agent-profile.ts';
import { usePreloadChat } from '../../hooks/servers/use-preload-chat.ts';
import { useSidebarNavigate } from '../../hooks/shell/sidebar-navigate.tsx';
import { usePressNavigationWith } from '../../hooks/shell/use-press-navigation.ts';
import { captainChatRoute } from '../agent-panel/captain-chat-route.ts';
import { DmNavigationContextMenu } from '../shell/dm-navigation-context-menu.tsx';
import { CaptainFolderGroup } from './captain-folder-group.tsx';
import { CaptainFolderMenuContext, CaptainsSectionMenu } from './captain-folder-menu.tsx';
import { groupCaptains } from './captain-groups.ts';
import { CaptainNavigationRow } from './captain-rows.tsx';
import { CaptainTileHoverCard } from './captain-tile-hover-card.tsx';
import { CapySection } from './capy-section.tsx';
import type { CaptainPresence } from './sidebar-model.ts';
import { useCaptainFolderMenu } from './use-captain-folder-menu.tsx';
import { useCaptainTile } from './use-capy-sidebar-rows.ts';

const tileAvatarSize = 48;

export function CaptainTiles({
    agentDmChatIds,
    agentIds,
    selectedCaptainId,
    selectedChatId,
    serverId,
    slug,
}: {
    agentDmChatIds: Readonly<Record<string, string>>;
    agentIds: readonly string[];
    selectedCaptainId: string | undefined;
    selectedChatId: string | undefined;
    serverId: string;
    slug: string;
}) {
    const unpinnedAgentIds = useUnpinnedAgentIds(serverId);
    const storedFolders = useCaptainFolders(serverId)?.folders ?? null;
    const { folders, loose, pinned } = React.useMemo(
        () => groupCaptains(agentIds, unpinnedAgentIds, storedFolders),
        [agentIds, storedFolders, unpinnedAgentIds]
    );
    const folderMenu = useCaptainFolderMenu(serverId, folders, storedFolders);
    const setPinned = useSetAgentPinned(serverId);
    const isCurrent = (agentId: string) =>
        agentId === selectedCaptainId ||
        (selectedChatId !== undefined && agentDmChatIds[agentId] === selectedChatId);
    const rows = (ids: readonly string[], label: string) =>
        ids.length > 0 ? (
            <Sidebar.Menu aria-label={label}>
                {ids.map((agentId) => (
                    <CaptainNavigationRow
                        agentId={agentId}
                        isCurrent={isCurrent(agentId)}
                        key={agentId}
                        onSetPinned={setPinned}
                        serverId={serverId}
                        slug={slug}
                    />
                ))}
            </Sidebar.Menu>
        ) : null;
    return (
        <CapySection
            actions={<CaptainsSectionMenu onNewFolder={() => folderMenu.value.openCreate()} />}
            label="Captains"
        >
            {pinned.length > 0 ? (
                <ul aria-label="Pinned Captains" className="captain-tiles">
                    {pinned.map((agentId) => (
                        <li key={agentId}>
                            <CaptainTileLink
                                agentId={agentId}
                                isCurrent={isCurrent(agentId)}
                                key={agentId}
                                onSetPinned={setPinned}
                                serverId={serverId}
                                slug={slug}
                            />
                        </li>
                    ))}
                </ul>
            ) : null}
            <CaptainFolderMenuContext value={folderMenu.value}>
                {loose.length > 0 || folders.length > 0 ? (
                    <div className="captain-rows">
                        {rows(loose, 'Captains')}
                        {folders.map((folder) => (
                            <CaptainFolderGroup folder={folder} key={folder.id}>
                                {rows(folder.agentIds, folder.name)}
                            </CaptainFolderGroup>
                        ))}
                    </div>
                ) : null}
            </CaptainFolderMenuContext>
            {folderMenu.dialog}
        </CapySection>
    );
}

export const CaptainTileLink = React.memo(function CaptainTileLink({
    agentId,
    isCurrent,
    onSetPinned,
    serverId,
    slug,
}: {
    agentId: string;
    isCurrent: boolean;
    onSetPinned: (agentId: string, pinned: boolean) => void;
    serverId: string;
    slug: string;
}) {
    const tile = useCaptainTile(serverId, agentId);
    const dmChatId = tile?.dmChatId ?? undefined;
    const { preload: preloadChat } = usePreloadChat(serverId, dmChatId);
    const preloadAgent = usePreloadAgentRecord(serverId, agentId);
    const preloadHoverCard = usePreloadAgentHoverCard(serverId, agentId);
    const preload = React.useCallback(() => {
        preloadChat();
        preloadAgent();
        preloadHoverCard();
    }, [preloadAgent, preloadChat, preloadHoverCard]);
    const href = captainChatRoute(slug, agentId);
    const open = React.useCallback(() => showCaptainPanel(agentId), [agentId]);
    const pressRef = usePressNavigationWith(useSidebarNavigate(), href, () => {
        preload();
        open();
    });
    if (!tile) {
        return null;
    }
    const label = [
        tile.name,
        tile.presence ? presenceLabels[tile.presence] : null,
        tile.unreadCount > 0 ? `${tile.unreadCount} unread` : null,
    ]
        .filter(Boolean)
        .join(', ');

    return (
        <DmNavigationContextMenu
            agentId={agentId}
            chatId={tile.dmChatId}
            chatName={tile.name}
            href={href}
            layout="tile"
            pin={{ pinned: true, setPinned: (pinned) => onSetPinned(agentId, pinned) }}
        >
            <CaptainTileHoverCard agentId={agentId} agentName={tile.name} serverId={serverId}>
                <Link
                    aria-current={isCurrent ? 'page' : undefined}
                    aria-label={label}
                    className="captain-tile"
                    data-unread={tile.unreadCount > 0 || undefined}
                    href={href}
                    onFocus={preload}
                    onHoverStart={preload}
                    onPress={open}
                    ref={pressRef}
                >
                    <Badge.Anchor style={{ height: tileAvatarSize, width: tileAvatarSize }}>
                        <EntityAvatar name={tile.name} size={tileAvatarSize} src={tile.avatarUrl} />
                        {tile.unreadCount > 0 ? (
                            <Badge className="tabular-nums" color="accent" size="md">
                                {tile.unreadCount > 99 ? '99+' : tile.unreadCount}
                            </Badge>
                        ) : null}
                        {tile.presence ? (
                            <Badge
                                color={presenceBadgeColors[tile.presence]}
                                data-agent-status={tile.presence}
                                placement="bottom-right"
                                size="sm"
                            >
                                {tile.presence === 'working' ? (
                                    <LoadingMark aria-label="Working" />
                                ) : null}
                            </Badge>
                        ) : null}
                    </Badge.Anchor>
                    <span aria-hidden="true" className="captain-tile__name">
                        <span className="captain-tile__name-text">{tile.name}</span>
                    </span>
                </Link>
            </CaptainTileHoverCard>
        </DmNavigationContextMenu>
    );
});

const presenceLabels = {
    error: 'needs attention',
    paused: 'paused',
    working: 'working',
} as const satisfies Record<CaptainPresence, string>;

const presenceBadgeColors = {
    error: 'danger',
    paused: 'default',
    working: 'default',
} as const satisfies Record<CaptainPresence, string>;
