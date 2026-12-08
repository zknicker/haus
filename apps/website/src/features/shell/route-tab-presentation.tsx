import {
    Activity03Icon,
    Chat01Icon,
    CheckListIcon,
    File01Icon,
    Search01Icon,
    Settings01Icon,
    TaskDone01Icon,
    UserCircleIcon,
    UserMultiple02Icon,
} from '@hugeicons-pro/core-stroke-rounded';
import type { IconSvgElement } from '@hugeicons/react';
import type { RouteTab } from '../../hooks/shell/use-route-tab.ts';
import type { AppSection } from '../../routes/app/server-route-state.ts';

export function getRouteTabIcon(tab: RouteTab): IconSvgElement {
    switch (tab) {
        case 'issues':
            return TaskDone01Icon;
        case 'tasks':
            return CheckListIcon;
        case 'artifacts':
            return File01Icon;
        case 'search':
            return Search01Icon;
        case 'chat':
            return Chat01Icon;
        case 'activity':
            return Activity03Icon;
        case 'members':
            return UserMultiple02Icon;
    }
}

export function getSectionTabIcon(section: AppSection): IconSvgElement {
    switch (section) {
        case 'agent':
            return UserCircleIcon;
        case 'settings':
            return Settings01Icon;
        default:
            return getRouteTabIcon(section);
    }
}
