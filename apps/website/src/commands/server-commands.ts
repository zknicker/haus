import type { Agent, Chat } from '@haus/api';
import { toast } from '@heroui/react';
import {
    ArchiveIcon,
    CommandIcon,
    ComputerIcon,
    CopyLinkIcon,
    CursorTextIcon,
    Home01Icon,
    UserCircleIcon,
} from '@hugeicons-pro/core-stroke-rounded';
import {
    activityRoute,
    driveRoute,
    issuesRoute,
    serverArchivedChatsRoute,
    serverChatRoute,
    serverComputersRoute,
    serverRoute,
    serverSearchRoute,
    serverSettingsSectionRoute,
    tasksRoute,
} from '../features/servers/server-routes.ts';
import { settingsNavItems } from '../features/settings/layout/navigation.ts';
import { getRouteTabIcon } from '../features/shell/route-tab-presentation.tsx';
import { isRailSection, railShortcutText } from '../features/shortcuts/rail-shortcuts.ts';
import { isMacPlatform } from '../hooks/browser/browser-shortcut-keys.ts';
import { writeClipboardText } from '../lib/clipboard.ts';
import { requestChatComposerFocus } from './chat-composer-focus.ts';
import type { AppCommand, AppCommandGroup } from './types.ts';
import { filterCommandGroups } from './types.ts';

export interface CommandContext {
    agents: Agent[];
    chats: Chat[];
    devMode: boolean;
    navigate: (path: string) => void;
    openAgentProfile: (agentId: string) => void;
    pathname: string;
    role: 'admin' | 'member' | 'owner';
    serverSlug: string;
    setDevMode: (enabled: boolean) => void;
}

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

export function getCurrentChatId(pathname: string, serverSlug: string) {
    const prefix = `/s/${serverSlug}/chats/`;
    return pathname.startsWith(prefix)
        ? decodeURIComponent(pathname.slice(prefix.length).split('/')[0] ?? '')
        : null;
}

function buildNavigationGroup(context: CommandContext) {
    const routes = [
        {
            icon: getRouteTabIcon('search'),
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
            icon: getRouteTabIcon('issues'),
            id: 'issues',
            route: issuesRoute(context.serverSlug),
            title: 'Work · Issues',
        },
        {
            icon: getRouteTabIcon('tasks'),
            id: 'tasks',
            route: tasksRoute(context.serverSlug),
            title: 'Find tasks',
        },
        {
            icon: getRouteTabIcon('artifacts'),
            id: 'drive',
            route: driveRoute(context.serverSlug),
            title: 'Drive',
        },
        {
            icon: getRouteTabIcon('activity'),
            id: 'activity',
            route: activityRoute(context.serverSlug),
            title: 'Activity',
        },
        {
            icon: getRouteTabIcon('members'),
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
                    shortcut: isRailSection(item.id)
                        ? railShortcutText(item.id, isMacPlatform())
                        : undefined,
                    title: item.title,
                }) satisfies AppCommand
        ),
        id: 'navigation',
        title: 'Navigation',
    } satisfies AppCommandGroup;
}

function buildChatGroups(context: CommandContext) {
    const toCommand = (chat: Chat) => {
        const agent = chat.peerAgentId
            ? context.agents.find((candidate) => candidate.id === chat.peerAgentId)
            : null;
        const title =
            chat.kind === 'channel'
                ? (chat.name ?? 'project')
                : (agent?.displayName ?? shortPeerLabel(chat));

        return {
            icon:
                chat.kind === 'channel'
                    ? { color: chat.color, icon: chat.icon, kind: 'channel' }
                    : {
                          agentId: chat.peerAgentId,
                          fallbackLabel: title,
                          kind: 'agent-avatar',
                      },
            id: `chat.${chat.id}`,
            keywords: ['chat', chatKindKeywords[chat.kind], title, agent?.handle ?? ''],
            opensPage: true,
            run: () => context.navigate(serverChatRoute(context.serverSlug, chat.id)),
            title,
        } satisfies AppCommand;
    };

    return [
        {
            commands: context.chats.filter((chat) => chat.kind === 'channel').map(toCommand),
            id: 'channels',
            title: 'Projects',
        },
        {
            commands: context.chats
                .filter((chat) => chat.kind === 'captain' && !chat.peerAgentRetired)
                .map(toCommand),
            id: 'captain-chats',
            title: 'Captains',
        },
        {
            commands: context.chats
                .filter((chat) => chat.kind === 'dm' && !chat.peerAgentRetired)
                .map(toCommand),
            id: 'direct-messages',
            title: 'DMs',
        },
    ] satisfies AppCommandGroup[];
}

const chatKindKeywords: Record<Chat['kind'], string> = {
    captain: 'captain chat agent',
    channel: 'project channel room',
    dm: 'direct message dm',
};

function buildCurrentChatGroup(context: CommandContext, currentChat: Chat) {
    const agent = currentChat.peerAgentId
        ? context.agents.find((candidate) => candidate.id === currentChat.peerAgentId)
        : null;

    return {
        commands: [
            ...(currentChat.peerAgentRetired
                ? []
                : [
                      {
                          icon: CursorTextIcon,
                          id: 'current-chat.focus-composer',
                          keywords: ['chat', 'composer', 'prompt', 'input', 'message'],
                          run: requestChatComposerFocus,
                          title: 'Focus Composer',
                      } satisfies AppCommand,
                  ]),
            {
                icon: CopyLinkIcon,
                id: 'current-chat.copy-link',
                keywords: ['chat', 'copy', 'link', 'url'],
                run: async () => {
                    await writeClipboardText(window.location.href);
                    toast.success('Chat link copied');
                },
                title: 'Copy Chat Link',
            },
            ...(agent
                ? [
                      {
                          icon: UserCircleIcon,
                          id: 'current-chat.open-agent-profile',
                          keywords: ['chat', 'captain', 'agent', 'profile', 'assistant'],
                          opensPage: true,
                          run: () => context.openAgentProfile(agent.id),
                          title: 'Captain Profile',
                      } satisfies AppCommand,
                  ]
                : []),
        ],
        id: 'current-chat',
        title: 'Current Chat',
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

function shortPeerLabel(chat: Chat) {
    const id = chat.peerAgentDisplayName ?? chat.peerUserId ?? 'DM';
    return id.length > 24 ? `${id.slice(0, 21)}…` : id;
}
