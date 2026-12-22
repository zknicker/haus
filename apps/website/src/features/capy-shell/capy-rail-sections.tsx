import { Badge, buttonVariants, Tooltip } from '@heroui/react';
import {
    Activity03Icon,
    CheckListIcon,
    Folder01Icon,
    InboxIcon,
} from '@hugeicons-pro/core-stroke-rounded';
import type { IconSvgElement } from '@hugeicons/react';
import * as React from 'react';
import { Link } from 'react-aria-components';
import { useLocation } from 'react-router-dom';
import { Icon } from '../../components/ui/icon.tsx';
import { TooltipGroupContent } from '../../components/ui/tooltip-group.tsx';
import { isMacPlatform } from '../../hooks/browser/browser-shortcut-keys.ts';
import { useOpenDecisionCount } from '../../hooks/decisions/use-open-decisions.ts';
import { useSidebarNavigate } from '../../hooks/shell/sidebar-navigate.tsx';
import { usePressNavigationWith } from '../../hooks/shell/use-press-navigation.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';
import { preloadServerSection, serverRouteModules } from '../../routes/app/server-route-modules.ts';
import {
    activityRoute,
    driveRoute,
    inboxRoute,
    issuesRoute,
    serverRoute,
    tasksRoute,
} from '../servers/server-routes.ts';
import { ShortcutChord } from '../settings/shortcuts/shortcut-chord.tsx';
import { shellRailItemClassName } from '../shell/shell-rail.tsx';
import { type RailSection, railChord } from '../shortcuts/rail-shortcuts.ts';
import { requestHomePromptFocus } from './home-prompt-focus.ts';
import { TaskWalkKeys } from './task-walk-keys.tsx';
import { useRailShortcut, useTaskShortcut } from './use-window-shortcut.ts';

export function CapyRailSections({ serverId, slug }: { serverId: string; slug: string }) {
    const navigate = useSidebarNavigate();
    useRailShortcut('tasks', () => {
        preloadServerSection('tasks');
        navigate(tasksRoute(slug));
    });
    useTaskShortcut('new-task', () => {
        navigate(serverRoute(slug));
        requestHomePromptFocus();
    });
    const { pathname } = useLocation();
    const current = (route: string) => pathname === route || pathname.startsWith(route + '/');
    const preloadActivity = usePreloadActivity(serverId);
    const decisionCount = useOpenDecisionCount(serverId) ?? 0;
    return (
        <nav aria-label="Sections" className="contents">
            <TaskWalkKeys serverId={serverId} slug={slug} />
            <RailLink
                badge={decisionCount}
                isCurrent={current(inboxRoute(slug))}
                href={inboxRoute(slug)}
                icon={InboxIcon}
                label="Inbox"
                linkLabel={
                    decisionCount > 0
                        ? `Inbox, ${decisionCount} ${decisionCount === 1 ? 'Decision' : 'Decisions'}`
                        : 'Inbox'
                }
                onPreload={preloadInbox}
                section="inbox"
            />
            <RailLink
                isCurrent={current(tasksRoute(slug)) || current(issuesRoute(slug))}
                href={issuesRoute(slug)}
                icon={CheckListIcon}
                label="Work"
                onPreload={preloadIssues}
                section="issues"
            />
            <RailLink
                isCurrent={current(driveRoute(slug))}
                href={driveRoute(slug)}
                icon={Folder01Icon}
                label="Drive"
                onPreload={preloadDrive}
                section="drive"
            />
            <RailLink
                isCurrent={current(activityRoute(slug))}
                href={activityRoute(slug)}
                icon={Activity03Icon}
                label="Activity"
                onPreload={preloadActivity}
                section="activity"
            />
        </nav>
    );
}

const RailLink = React.memo(function RailLink({
    isCurrent,
    badge,
    href,
    icon,
    label,
    linkLabel = label,
    onPreload: preload,
    section,
}: {
    isCurrent: boolean;
    badge?: number;
    href: string;
    icon: IconSvgElement;
    label: string;
    linkLabel?: string;
    onPreload: () => void;
    section: RailSection;
}) {
    const navigate = useSidebarNavigate();
    const pressRef = usePressNavigationWith(navigate, href, preload);
    useRailShortcut(section, () => {
        preload();
        navigate(href);
    });
    const link = (
        <Tooltip>
            <Link
                aria-current={isCurrent ? 'page' : undefined}
                aria-label={linkLabel}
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
    if (badge === undefined) {
        return link;
    }
    return (
        <Badge.Anchor>
            {link}
            {badge > 0 ? (
                <Badge className="tabular-nums" color="default" size="sm" variant="soft">
                    {badge}
                </Badge>
            ) : null}
        </Badge.Anchor>
    );
});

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

function preloadInbox() {
    serverRouteModules.inbox().catch(() => undefined);
}

function preloadIssues() {
    preloadServerSection('issues');
}

function preloadDrive() {
    preloadServerSection('artifacts');
}
