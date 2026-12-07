import { buttonVariants, Tooltip } from '@heroui/react';
import {
    Activity03Icon,
    CheckListIcon,
    Folder01Icon,
    TaskDone01Icon,
} from '@hugeicons-pro/core-stroke-rounded';
import type { IconSvgElement } from '@hugeicons/react';
import * as React from 'react';
import { Link } from 'react-aria-components';
import { useLocation } from 'react-router-dom';
import { Icon } from '../../components/ui/icon.tsx';
import { TooltipGroupContent } from '../../components/ui/tooltip-group.tsx';
import { isMacPlatform } from '../../hooks/browser/browser-shortcut-keys.ts';
import { useSidebarNavigate } from '../../hooks/shell/sidebar-navigate.tsx';
import { usePressNavigationWith } from '../../hooks/shell/use-press-navigation.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';
import { preloadServerSection } from '../../routes/app/server-route-modules.ts';
import { activityRoute, driveRoute, issuesRoute, tasksRoute } from '../servers/server-routes.ts';
import { ShortcutChord } from '../settings/shortcuts/shortcut-chord.tsx';
import { shellRailItemClassName } from '../shell/shell-rail.tsx';
import { type RailSection, railChord } from '../shortcuts/rail-shortcuts.ts';
import { useRailShortcut } from './use-rail-shortcut.ts';

export function CapyRailSections({ serverId, slug }: { serverId: string; slug: string }) {
    const preloadActivity = usePreloadActivity(serverId);
    return (
        <nav aria-label="Sections" className="contents">
            <RailLink
                href={issuesRoute(slug)}
                icon={TaskDone01Icon}
                label="Issues"
                onPreload={preloadIssues}
                section="issues"
            />
            <RailLink
                href={tasksRoute(slug)}
                icon={CheckListIcon}
                label="Tasks"
                onPreload={preloadTasks}
                section="tasks"
            />
            <RailLink
                href={driveRoute(slug)}
                icon={Folder01Icon}
                label="Drive"
                onPreload={preloadDrive}
                section="drive"
            />
            <RailLink
                href={activityRoute(slug)}
                icon={Activity03Icon}
                label="Activity"
                onPreload={preloadActivity}
                section="activity"
            />
        </nav>
    );
}

function RailLink({
    href,
    icon,
    label,
    onPreload: preload,
    section,
}: {
    href: string;
    icon: IconSvgElement;
    label: string;
    onPreload: () => void;
    section: RailSection;
}) {
    const { pathname } = useLocation();
    const navigate = useSidebarNavigate();
    const pressRef = usePressNavigationWith(navigate, href, preload);
    useRailShortcut(section, () => {
        preload();
        navigate(href);
    });
    return (
        <Tooltip>
            <Link
                aria-current={
                    pathname === href || pathname.startsWith(`${href}/`) ? 'page' : undefined
                }
                aria-label={label}
                className={railLinkClass}
                href={href}
                onFocus={preload}
                onHoverStart={preload}
                ref={pressRef}
            >
                <Icon aria-hidden="true" icon={icon} />
            </Link>
            <TooltipGroupContent>
                {label}
                <RailShortcutKeys section={section} />
            </TooltipGroupContent>
        </Tooltip>
    );
}

function RailShortcutKeys({ section }: { section: RailSection }) {
    const [isMac] = React.useState(isMacPlatform);
    return <ShortcutChord chord={railChord(section)} isMac={isMac} />;
}

const railLinkClass = `${buttonVariants({ isIconOnly: true, size: 'sm', variant: 'ghost' })} ${shellRailItemClassName}`;

function usePreloadActivity(serverId: string) {
    const utils = hausTrpc.useUtils();
    return React.useCallback(() => {
        preloadServerSection('activity');
        void utils.stats.live.prefetch({ serverId }, queryPolicy.syncedSnapshot);
    }, [serverId, utils]);
}

function preloadIssues() {
    preloadServerSection('issues');
}

function preloadTasks() {
    preloadServerSection('tasks');
}

function preloadDrive() {
    preloadServerSection('artifacts');
}
