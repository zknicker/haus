import { Sidebar } from '@heroui-pro/react';
import * as React from 'react';
import { useLocation } from 'react-router-dom';
import {
    resolveSelectedCaptainId,
    resolveSelectedChatId,
} from '../../routes/app/server-route-state.ts';
import { taskRoute } from '../servers/server-routes.ts';
import { ShellSidebarPageContent } from '../shell/shell-sidebar.tsx';
import { CaptainSection } from './captain-section.tsx';
import { CapySection } from './capy-section.tsx';
import { OpenTaskNavigationRow, PersonNavigationRow } from './capy-sidebar-rows.tsx';
import type { CapySidebarSection, OpenTaskSlot } from './sidebar-layout.ts';
import { SidebarProjects } from './sidebar-projects.tsx';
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
                    pathname={selection.pathname}
                    serverId={serverId}
                    slug={slug}
                    tasks={section.tasks}
                />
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

function TaskSection({
    pathname,
    serverId,
    slug,
    tasks,
}: {
    pathname: string;
    serverId: string;
    slug: string;
    tasks: readonly OpenTaskSlot[];
}) {
    const [folded, setFolded] = React.useState<ReadonlySet<string>>(new Set());
    const toggle = React.useCallback((id: string) => {
        setFolded((current) => {
            const next = new Set(current);
            if (next.has(id)) {
                next.delete(id);
            } else {
                next.add(id);
            }
            return next;
        });
    }, []);
    const visible = React.useMemo(() => {
        const rows = [];
        for (let index = 0; index < tasks.length; index++) {
            const task = tasks[index];
            if (!task) {
                continue;
            }
            const skip = folded.has(task.taskId) ? (task.descendants ?? 0) : 0;
            rows.push({
                task,
                hidden: skip ? tasks.slice(index + 1, index + 1 + skip) : undefined,
            });
            index += skip;
        }
        return rows;
    }, [tasks, folded]);

    return (
        <CapySection label="Tasks">
            <Sidebar.Menu aria-label="Tasks">
                {visible.map(({ task, hidden }) => (
                    <OpenTaskNavigationRow
                        hiddenTasks={hidden}
                        isCurrent={pathname === taskRoute(slug, task.shortId)}
                        key={task.taskId}
                        onToggle={toggle}
                        serverId={serverId}
                        slug={slug}
                        slot={task}
                    />
                ))}
            </Sidebar.Menu>
        </CapySection>
    );
}
