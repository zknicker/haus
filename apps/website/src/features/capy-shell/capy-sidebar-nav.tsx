import { Badge, Button, Dropdown, Kbd, Label, Tooltip } from '@heroui/react';
import {
    Activity03Icon,
    CheckListIcon,
    Folder01Icon,
    GridViewIcon,
    InboxIcon,
} from '@hugeicons-pro/core-stroke-rounded';
import type { IconSvgElement } from '@hugeicons/react';
import * as React from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import { isMacPlatform } from '../../hooks/browser/browser-shortcut-keys.ts';
import { useOpenDecisionCount } from '../../hooks/decisions/use-open-decisions.ts';
import { useOptionalDesktopPanes } from '../../hooks/desktop-panes/desktop-panes-context.ts';
import { opensPlace } from '../../hooks/desktop-panes/open-gesture.ts';
import { useFocusedPathname } from '../../hooks/desktop-panes/use-focused-pane.ts';
import { useSidebarNavigate } from '../../hooks/shell/sidebar-navigate.tsx';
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
import { type NavSection, sectionShortcutText } from '../shortcuts/section-shortcuts.ts';

export function CapySidebarNav({ serverId, slug }: { serverId: string; slug: string }) {
    const pathname = useFocusedPathname();
    const current = (route: string) => pathname === route || pathname.startsWith(route + '/');
    const preloadActivity = usePreloadActivity(serverId);
    const decisionCount = useOpenDecisionCount(serverId) ?? 0;
    const decisions =
        decisionCount > 0
            ? `, ${decisionCount} ${decisionCount === 1 ? 'Decision' : 'Decisions'}`
            : '';
    return (
        <Dropdown>
            <Tooltip>
                <Button
                    aria-label={`Sections${decisions}`}
                    className="text-muted aria-expanded:text-foreground overflow-visible"
                    isIconOnly
                    size="sm"
                    variant="ghost"
                >
                    <Badge.Anchor>
                        <Icon icon={GridViewIcon} size={18} />
                        {decisionCount > 0 ? (
                            <Badge className="tabular-nums" color="accent" size="sm">
                                {decisionCount}
                            </Badge>
                        ) : null}
                    </Badge.Anchor>
                </Button>
                <Tooltip.Content>Sections</Tooltip.Content>
            </Tooltip>
            <Dropdown.Popover placement="top end">
                <Dropdown.Menu aria-label="Sections" className="min-w-64">
                    <NavLink
                        badge={decisionCount}
                        href={inboxRoute(slug)}
                        icon={InboxIcon}
                        isCurrent={current(inboxRoute(slug))}
                        label="Inbox"
                        linkLabel={`Inbox${decisions}`}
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
                </Dropdown.Menu>
            </Dropdown.Popover>
        </Dropdown>
    );
}

function NavLink({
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
    const panes = useOptionalDesktopPanes();
    const navigate = useSidebarNavigate();
    const current = isCurrent ? 'page' : undefined;
    return (
        <Dropdown.Item
            aria-label={linkLabel}
            className={isCurrent ? 'bg-default' : undefined}
            href={panes ? undefined : href}
            id={section}
            onAction={panes ? () => navigate(href) : undefined}
            onFocus={preload}
            onHoverStart={preload}
            render={(props) =>
                'href' in props ? (
                    <a {...props} aria-current={current}>
                        {props.children}
                    </a>
                ) : (
                    <div {...props} {...opensPlace} aria-current={current} />
                )
            }
            textValue={label}
        >
            <Icon icon={icon} size={16} />
            <Label>{label}</Label>
            {badge > 0 ? <span className="text-muted text-xs tabular-nums">{badge}</span> : null}
            <Kbd slot="keyboard">{sectionShortcutText(section, isMacPlatform())}</Kbd>
        </Dropdown.Item>
    );
}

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
