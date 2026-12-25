import * as React from 'react';
import { useSidebarNavigate } from '../../hooks/shell/sidebar-navigate.tsx';
import {
    activityRoute,
    driveRoute,
    inboxRoute,
    issuesRoute,
    tasksRoute,
} from '../servers/server-routes.ts';
import { type NavSection, navSections } from '../shortcuts/section-shortcuts.ts';
import { NewTaskKeys } from './new-task-keys.tsx';
import { TaskWalkKeys } from './task-walk-keys.tsx';
import { useSectionShortcut } from './use-window-shortcut.ts';

export const CapyShellKeys = React.memo(function CapyShellKeys({
    serverId,
    slug,
}: {
    serverId: string;
    slug: string;
}) {
    return (
        <>
            <NewTaskKeys slug={slug} />
            <TaskWalkKeys serverId={serverId} slug={slug} />
            {navSections.map(({ id }) => (
                <SectionKeys href={sectionRoutes[id](slug)} key={id} section={id} />
            ))}
        </>
    );
});

function SectionKeys({ href, section }: { href: string; section: NavSection }) {
    const navigate = useSidebarNavigate();
    useSectionShortcut(section, () => navigate(href));
    return null;
}

const sectionRoutes: Record<NavSection, (slug: string) => string> = {
    activity: activityRoute,
    drive: driveRoute,
    inbox: inboxRoute,
    issues: issuesRoute,
    tasks: tasksRoute,
};
