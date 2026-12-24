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
import { TooltipGroup, TooltipGroupContent } from '../../components/ui/tooltip-group.tsx';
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
    tasksRoute,
} from '../servers/server-routes.ts';
import { ShortcutChord } from '../settings/shortcuts/shortcut-chord.tsx';
import { type NavSection, sectionChord } from '../shortcuts/section-shortcuts.ts';

export function CapySidebarNav({ serverId, slug }: { serverId: string; slug: string }) {
    const { pathname } = useLocation();
    const current = (route: string) => pathname === route || pathname.startsWith(route + '/');
    const preloadActivity = usePreloadActivity(serverId);
    const decisionCount = useOpenDecisionCount(serverId) ?? 0;
    return (
        <nav aria-label="Sections" className="capy-sidebar-nav">
            <TooltipGroup placement="bottom">
                <NavLink
                    badge={decisionCount}
                    href={inboxRoute(slug)}
                    icon={InboxIcon}
                    isCurrent={current(inboxRoute(slug))}
                    label="Inbox"
                    linkLabel={
                        decisionCount > 0
                            ? `Inbox, ${decisionCount} ${decisionCount === 1 ? 'Decision' : 'Decisions'}`
                            : 'Inbox'
                    }
                    onPreload={serverRouteModules.inbox.preload}
                    section="inbox"
                />
                <NavLink
                    href={issuesRoute(slug)}
                    icon={CheckListIcon}
                    isCurrent={pathname === tasksRoute(slug) || current(issuesRoute(slug))}
                    label="Work"
                    onPreload={preloadIssues}
                    section="issues"
                />
                <NavLink
                    href={driveRoute(slug)}
                    icon={Folder01Icon}
                    isCurrent={current(driveRoute(slug))}
                    label="Drive"
                    onPreload={preloadDrive}
                    section="drive"
                />
                <NavLink
                    href={activityRoute(slug)}
                    icon={Activity03Icon}
                    isCurrent={current(activityRoute(slug))}
                    label="Activity"
                    onPreload={preloadActivity}
                    section="activity"
                />
            </TooltipGroup>
        </nav>
    );
}

const NavLink = React.memo(function NavLink({
    badge = 0,
    href,
    icon,
    isCurrent,
    label,
    linkLabel = label,
    onPreload: preload,
    section,
}: {
    badge?: number;
    href: string;
    icon: IconSvgElement;
    isCurrent: boolean;
    label: string;
    linkLabel?: string;
    onPreload: () => void;
    section: NavSection;
}) {
    const pressRef = usePressNavigationWith(useSidebarNavigate(), href, preload);
    return (
        <Tooltip>
            <Link
                aria-current={isCurrent ? 'page' : undefined}
                aria-label={linkLabel}
                className={navLinkClass}
                href={href}
                onFocus={preload}
                onHoverStart={preload}
                ref={pressRef}
            >
                <Badge.Anchor>
                    <Icon aria-hidden="true" icon={icon} />
                    {badge > 0 ? (
                        <Badge className="tabular-nums" color="accent" size="sm">
                            {badge}
                        </Badge>
                    ) : null}
                </Badge.Anchor>
            </Link>
            <TooltipGroupContent>
                {label}
                <SectionShortcutKeys section={section} />
            </TooltipGroupContent>
        </Tooltip>
    );
});

function SectionShortcutKeys({ section }: { section: NavSection }) {
    const [isMac] = React.useState(isMacPlatform);
    return <ShortcutChord chord={sectionChord(section)} isMac={isMac} />;
}

const navLinkClass = `${buttonVariants({ isIconOnly: true, size: 'sm', variant: 'ghost' })} capy-sidebar-nav__item`;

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

function preloadDrive() {
    preloadServerSection('artifacts');
}
