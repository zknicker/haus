import {
    Activity03Icon,
    ArchiveIcon,
    CheckListIcon,
    CommandIcon,
    ComputerIcon,
    Folder01Icon,
    Home01Icon,
    Search01Icon,
    TaskDone01Icon,
    UserMultiple02Icon,
} from '@hugeicons-pro/core-stroke-rounded';
import {
    activityRoute,
    driveRoute,
    issuesRoute,
    serverArchivedChatsRoute,
    serverComputersRoute,
    serverRoute,
    serverSearchRoute,
    serverSettingsSectionRoute,
    tasksRoute,
} from '../features/servers/server-routes.ts';
import { settingsNavItems } from '../features/settings/layout/navigation.ts';
import { isNavSection, sectionShortcutText } from '../features/shortcuts/section-shortcuts.ts';
import { isMacPlatform } from '../hooks/browser/browser-shortcut-keys.ts';
import { buildChatGroups, buildCurrentChatGroup } from './chat-commands.ts';
import { getCurrentChatId } from './current-chat-id.ts';
import type { AppCommand, AppCommandGroup, CommandContext } from './types.ts';
import { filterCommandGroups } from './types.ts';

export function buildCommandGroups(context: CommandContext) {
    const currentChatId = getCurrentChatId(context.pathname, context.serverSlug);
    const currentChat = context.chats.find((candidate) => candidate.id === currentChatId) ?? null;

    const groups: AppCommandGroup[] = [
        buildNavigationGroup(context),
        ...buildChatGroups(context),
        ...(currentChat ? [buildCurrentChatGroup(context, currentChat)] : []),
        buildSettingsGroup(context),
        buildDeveloperGroup(context),
    ];

    return filterCommandGroups(groups);
}

function buildNavigationGroup(context: CommandContext) {
    const routes = [
        {
            icon: Search01Icon,
            id: 'search',
            route: serverSearchRoute(context.serverSlug),
            title: 'Search',
        },
        {
            icon: Home01Icon,
            id: 'home',
            route: serverRoute(context.serverSlug),
            title: 'Home',
        },
        {
            icon: TaskDone01Icon,
            id: 'issues',
            route: issuesRoute(context.serverSlug),
            title: 'Work · Issues',
        },
        {
            icon: CheckListIcon,
            id: 'tasks',
            route: tasksRoute(context.serverSlug),
            title: 'Find tasks',
        },
        {
            icon: Folder01Icon,
            id: 'drive',
            route: driveRoute(context.serverSlug),
            title: 'Drive',
        },
        {
            icon: Activity03Icon,
            id: 'activity',
            route: activityRoute(context.serverSlug),
            title: 'Activity',
        },
        {
            icon: UserMultiple02Icon,
            id: 'members',
            route: serverSettingsSectionRoute(context.serverSlug, 'members'),
            title: 'Members',
        },
        {
            icon: ArchiveIcon,
            id: 'archived',
            route: serverArchivedChatsRoute(context.serverSlug),
            title: 'Archived chats',
        },
    ];

    return {
        commands: routes.map(
            (item) =>
                ({
                    disabledReason: item.route ? null : 'No Chat is available yet.',
                    icon: item.icon,
                    id: `navigation.${item.id}`,
                    keywords: ['go', 'open', item.id, item.title],
                    opensPage: true,
                    run: () => {
                        if (item.route) {
                            context.navigate(item.route);
                        }
                    },
                    shortcut: isNavSection(item.id)
                        ? sectionShortcutText(item.id, isMacPlatform())
                        : undefined,
                    title: item.title,
                }) satisfies AppCommand
        ),
        id: 'navigation',
        title: 'Navigation',
    } satisfies AppCommandGroup;
}

function buildSettingsGroup(context: CommandContext) {
    return {
        commands: settingsNavItems
            .filter((item) => item.access === 'everyone')
            .map((item) => ({
                icon: item.icon,
                id: `settings.${item.id}`,
                keywords: ['settings', 'preferences', item.id, item.label],
                opensPage: true,
                run: () =>
                    context.navigate(serverSettingsSectionRoute(context.serverSlug, item.id)),
                title: item.label,
            })),
        id: 'settings',
        title: 'Settings',
    } satisfies AppCommandGroup;
}

function buildDeveloperGroup(context: CommandContext) {
    return {
        commands: [
            {
                icon: CommandIcon,
                id: 'developer.toggle-dev-mode',
                keywords: ['developer', 'debug', 'dev'],
                run: () => context.setDevMode(!context.devMode),
                title: context.devMode ? 'Turn Dev Mode Off' : 'Turn Dev Mode On',
            },
            ...(context.role === 'member'
                ? []
                : [
                      {
                          icon: ComputerIcon,
                          id: 'developer.computers',
                          keywords: ['developer', 'device', 'computer', 'execution', 'health'],
                          opensPage: true,
                          run: () => context.navigate(serverComputersRoute(context.serverSlug)),
                          title: 'Devices',
                      } satisfies AppCommand,
                  ]),
        ],
        id: 'developer',
        title: 'Developer',
    } satisfies AppCommandGroup;
}
