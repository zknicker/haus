import { Sidebar } from '@heroui-pro/react';
import { useLocation } from 'react-router-dom';
import {
    resolveSelectedCaptainId,
    resolveSelectedChatId,
} from '../../routes/app/server-route-state.ts';
import { taskRoute } from '../servers/server-routes.ts';
import { ListedChatNavigationRow } from '../shell/chat-navigation-row.tsx';
import { ShellSidebarPageContent } from '../shell/shell-sidebar.tsx';
import { SortableChannelList } from '../shell/sortable-channel-list.tsx';
import { CaptainTiles } from './captain-tiles.tsx';
import { CapySection } from './capy-section.tsx';
import { OpenTaskNavigationRow, PersonNavigationRow } from './capy-sidebar-rows.tsx';
import type { CapySidebarSection } from './sidebar-layout.ts';
import { useCapySidebarSections } from './use-capy-sidebar.ts';
import { useUnreadRowWalk } from './use-unread-row-walk.ts';

export function CapySidebar({ serverId, slug }: { serverId: string; slug: string }) {
    const sections = useCapySidebarSections(serverId);
    const { pathname } = useLocation();
    const selection = {
        pathname,
        selectedCaptainId: resolveSelectedCaptainId(pathname, slug),
        selectedChatId: resolveSelectedChatId(pathname, slug),
    };

    return (
        <>
            <UnreadRowWalkKeys sections={sections} serverId={serverId} slug={slug} />
            <ShellSidebarPageContent>
                <div className="capy-sidebar flex flex-col gap-(--sidebar-section-gap) pt-2">
                    {sections?.map((section) => (
                        <CapySidebarSectionView
                            key={section.kind}
                            section={section}
                            selection={selection}
                            serverId={serverId}
                            slug={slug}
                        />
                    ))}
                </div>
            </ShellSidebarPageContent>
        </>
    );
}

function CapySidebarSectionView({
    section,
    selection,
    serverId,
    slug,
}: {
    section: CapySidebarSection;
    selection: {
        pathname: string;
        selectedCaptainId: string | undefined;
        selectedChatId: string | undefined;
    };
    serverId: string;
    slug: string;
}) {
    switch (section.kind) {
        case 'captains':
            return (
                <CaptainTiles
                    agentDmChatIds={section.agentDmChatIds}
                    agentIds={section.agentIds}
                    selectedCaptainId={selection.selectedCaptainId}
                    selectedChatId={selection.selectedChatId}
                    serverId={serverId}
                    slug={slug}
                />
            );
        case 'projects':
            return (
                <CapySection label="Projects">
                    {section.teamRoomId ? (
                        <Sidebar.Menu aria-label="Team room">
                            <ListedChatNavigationRow
                                chatId={section.teamRoomId}
                                isCurrent={section.teamRoomId === selection.selectedChatId}
                                serverId={serverId}
                                slug={slug}
                            />
                        </Sidebar.Menu>
                    ) : null}
                    {section.chatIds.length > 0 ? (
                        <SortableChannelList
                            channelIds={section.chatIds}
                            key={serverId}
                            label="Projects"
                            noun="project"
                            selectedChatId={selection.selectedChatId}
                            serverId={serverId}
                            slug={slug}
                        />
                    ) : null}
                </CapySection>
            );
        case 'open-tasks':
            return (
                <CapySection label="Tasks">
                    <Sidebar.Menu aria-label="Tasks">
                        {section.tasks.map((task) => (
                            <OpenTaskNavigationRow
                                isCurrent={selection.pathname === taskRoute(slug, task.shortId)}
                                key={task.taskId}
                                serverId={serverId}
                                slug={slug}
                                taskId={task.taskId}
                            />
                        ))}
                    </Sidebar.Menu>
                </CapySection>
            );
        case 'people':
            return (
                <CapySection label="People">
                    <Sidebar.Menu aria-label="People">
                        {section.chatIds.map((chatId) => (
                            <PersonNavigationRow
                                chatId={chatId}
                                isCurrent={chatId === selection.selectedChatId}
                                key={chatId}
                                serverId={serverId}
                                slug={slug}
                            />
                        ))}
                    </Sidebar.Menu>
                </CapySection>
            );
    }
}

function UnreadRowWalkKeys(props: Parameters<typeof useUnreadRowWalk>[0]) {
    useUnreadRowWalk(props);
    return null;
}
