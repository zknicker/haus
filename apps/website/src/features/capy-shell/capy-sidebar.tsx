import { Sidebar } from '@heroui-pro/react';
import { useLocation } from 'react-router-dom';
import {
    resolveSelectedCaptainId,
    resolveSelectedChatId,
} from '../../routes/app/server-route-state.ts';
import { taskRoute } from '../servers/server-routes.ts';
import { ShellSidebarPageContent } from '../shell/shell-sidebar.tsx';
import { CaptainSection } from './captain-section.tsx';
import { CapySection } from './capy-section.tsx';
import { PersonNavigationRow } from './capy-sidebar-rows.tsx';
import type { CapySidebarSection } from './sidebar-layout.ts';
import { SidebarProjects } from './sidebar-projects.tsx';
import { TaskSection } from './task-section.tsx';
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
        case 'projects':
            return (
                <SidebarProjects
                    key={serverId}
                    projectIds={section.chatIds}
                    selectedChatId={selection.selectedChatId}
                    serverId={serverId}
                    slug={slug}
                    teamRoomId={section.teamRoomId}
                />
            );
        case 'captains':
            return (
                <CaptainSection
                    agentIds={section.agentIds}
                    key={serverId}
                    selectedCaptainId={
                        selection.selectedCaptainId ??
                        (selection.selectedChatId
                            ? section.agentIds.find(
                                  (id) => section.agentDmChatIds[id] === selection.selectedChatId
                              )
                            : undefined)
                    }
                    serverId={serverId}
                    slug={slug}
                />
            );
        case 'open-tasks':
            return (
                <TaskSection
                    key={serverId}
                    selectedTaskId={
                        section.tasks.find(
                            (task) => taskRoute(slug, task.shortId) === selection.pathname
                        )?.taskId
                    }
                    serverId={serverId}
                    slug={slug}
                    tasks={section.tasks}
                />
            );
        case 'people':
            return (
                <CapySection id="people" label="People">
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
