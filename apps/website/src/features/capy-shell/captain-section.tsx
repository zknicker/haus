import * as React from 'react';
import { useCaptainFolders } from '../../hooks/members/use-captain-folders.ts';
import { placeGroupOrder } from '../shell/sidebar-order.ts';
import { SortableSidebarList } from '../shell/sortable-sidebar-list.tsx';
import { useSidebarOrder } from '../shell/use-sidebar-order.ts';
import { CaptainFolderGroup } from './captain-folder-group.tsx';
import { CaptainFolderMenuContext, CaptainsSectionMenu } from './captain-folder-menu.tsx';
import { groupCaptains } from './captain-groups.ts';
import { CaptainNavigationRow, DraggedCaptain } from './captain-rows.tsx';
import { CapySection } from './capy-section.tsx';
import { useCaptainFolderMenu } from './use-captain-folder-menu.tsx';

export function CaptainSection({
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
    const { orderedIds, saveOrder } = useSidebarOrder('captains', serverId, agentIds);
    const storedFolders = useCaptainFolders(serverId)?.folders ?? null;
    const { folders, loose } = React.useMemo(
        () => groupCaptains(orderedIds, storedFolders),
        [orderedIds, storedFolders]
    );
    const folderMenu = useCaptainFolderMenu(serverId, folders, storedFolders);
    const reorderGroup = (groupIds: readonly string[]) =>
        saveOrder(placeGroupOrder(orderedIds, groupIds));
    const isCurrent = (agentId: string) =>
        agentId === selectedCaptainId ||
        (selectedChatId !== undefined && agentDmChatIds[agentId] === selectedChatId);
    const rows = (ids: readonly string[], label: string) =>
        ids.length > 0 ? (
            <SortableSidebarList
                ids={ids}
                label={label}
                noun="captain"
                onReorder={reorderGroup}
                renderOverlay={(agentId) => (
                    <DraggedCaptain agentId={agentId} serverId={serverId} />
                )}
            >
                {(agentId) => (
                    <CaptainNavigationRow
                        agentId={agentId}
                        isCurrent={isCurrent(agentId)}
                        key={agentId}
                        serverId={serverId}
                        slug={slug}
                    />
                )}
            </SortableSidebarList>
        ) : null;
    return (
        <CapySection
            actions={<CaptainsSectionMenu onNewFolder={() => folderMenu.value.openCreate()} />}
            label="Captains"
        >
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
