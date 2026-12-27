import {
    Archive02Icon,
    BrowserIcon,
    Building06Icon,
    ChartColumnIcon,
    CommandIcon,
    ContrastIcon,
    CpuIcon,
    Folder01Icon,
    GitBranchIcon,
    GithubIcon,
    LaptopIcon,
    Layers01Icon,
    Notification03Icon,
    PlugSocketIcon,
    Settings02Icon,
    SparklesIcon,
    UserGroupIcon,
    UserIcon,
} from '@hugeicons-pro/core-stroke-rounded';
import type { IconSvgElement } from '@hugeicons/react';
import { shortcutRegistry } from '../../shortcuts/shortcut-registry.ts';

export const settingsNavItems = [
    {
        access: 'everyone',
        icon: UserIcon,
        id: 'profile',
        label: 'Profile',
        rows: ['Display name', 'Handle', 'Photo', 'Timezone', 'Sign out'],
    },
    {
        access: 'everyone',
        icon: Settings02Icon,
        id: 'preferences',
        label: 'Preferences',
        rows: [
            'Chat',
            'Show claims in chat',
            'Task messages',
            'Open links in your browser',
            'About',
            'Version',
        ],
    },
    {
        access: 'everyone',
        icon: ContrastIcon,
        id: 'appearance',
        label: 'Appearance',
        rows: [
            'Display',
            'Mode',
            'Text size',
            'Theme',
            'Create theme',
            'Colors',
            'Snow',
            'Background',
            'Background effect',
            'Brightness',
            'Blur',
            'Image opacity',
            'Bottom fade',
            'Overlay opacity',
            'Input opacity',
        ],
    },
    {
        access: 'everyone',
        icon: Notification03Icon,
        id: 'notifications',
        label: 'Notifications',
        rows: ['System notifications', 'Notify when needed', 'Test notification'],
    },
    {
        access: 'everyone',
        icon: CommandIcon,
        id: 'shortcuts',
        label: 'Shortcuts',
        rows: ['Keyboard shortcuts', ...shortcutRegistry.map((shortcut) => shortcut.command)],
    },
    {
        access: 'everyone',
        icon: Layers01Icon,
        id: 'servers',
        label: 'Servers',
        rows: ['Joined Servers', 'Switch Server', 'Create Server', 'Join Server'],
    },
    {
        access: 'everyone',
        icon: CpuIcon,
        id: 'models',
        label: 'Models',
        rows: [
            'Claude plan',
            'ChatGPT plan',
            'SuperGrok',
            'API keys',
            'Default connection',
            'Effort',
            'Fast',
            'Reported models',
        ],
    },
    {
        access: 'everyone',
        icon: GitBranchIcon,
        id: 'git',
        label: 'Git',
        rows: ['Branch prefix', 'Commit author'],
    },
    {
        access: 'everyone',
        icon: SparklesIcon,
        id: 'skills',
        label: 'Skills',
        rows: ['Skill library', 'Installed skills'],
    },
    {
        access: 'everyone',
        icon: PlugSocketIcon,
        id: 'connections',
        label: 'Connections',
        rows: ['MCP', 'Project access'],
    },
    {
        access: 'operator',
        icon: LaptopIcon,
        id: 'computers',
        label: 'Devices',
        rows: ['Add device', 'Secrets', '1Password', 'Updates'],
    },
    {
        access: 'everyone',
        icon: BrowserIcon,
        id: 'browser',
        label: 'Browser',
        rows: [
            'Site restrictions',
            'Domains',
            'Website',
            'Device',
            'Chrome access',
            'Cookies and site data',
        ],
    },
    {
        access: 'everyone',
        icon: Building06Icon,
        id: 'general',
        label: 'General',
        rows: ['Name', 'Address', 'Server ID', 'Idle compaction', 'Delete Server'],
    },
    {
        access: 'everyone',
        icon: UserGroupIcon,
        id: 'members',
        label: 'Members',
        rows: ['Invite', 'Invitations', 'Roles', 'Remove member', 'Leave Server'],
    },
    {
        access: 'everyone',
        icon: Folder01Icon,
        id: 'projects',
        label: 'Projects',
        rows: ['New project', 'Archived'],
    },
    {
        access: 'everyone',
        icon: GithubIcon,
        id: 'github',
        label: 'GitHub',
        rows: [
            'Repositories',
            'Account',
            'Add organization',
            'Add repository',
            'Manage access on GitHub',
            'Remove from Haus',
        ],
    },
    {
        access: 'everyone',
        icon: ChartColumnIcon,
        id: 'usage',
        label: 'Usage',
        rows: ['Tokens', 'Processed', 'Cache hit rate', 'Token usage detail'],
    },
    {
        access: 'everyone',
        icon: Archive02Icon,
        id: 'archived',
        label: 'Archived chats',
        rows: ['Restore'],
    },
] as const satisfies ReadonlyArray<{
    access: 'everyone' | 'operator';
    icon: IconSvgElement;
    id: string;
    label: string;
    rows: readonly string[];
}>;

export type SettingsNavItem = (typeof settingsNavItems)[number];
export type SettingsRouteTab = SettingsNavItem['id'];
export function settingsPageLabel(id: string | undefined) {
    return settingsNavItems.find((item) => item.id === id)?.label;
}

export const settingsNavSections = [
    {
        id: 'you',
        itemIds: ['profile', 'preferences', 'appearance', 'notifications', 'shortcuts', 'servers'],
        label: 'You',
    },
    { id: 'captains', itemIds: ['models', 'git', 'skills', 'connections'], label: 'Captains' },
    {
        id: 'haus',
        itemIds: [
            'general',
            'members',
            'projects',
            'github',
            'computers',
            'browser',
            'usage',
            'archived',
        ],
        label: 'Haus',
    },
] as const satisfies ReadonlyArray<{
    id: string;
    itemIds: readonly SettingsRouteTab[];
    label: string;
}>;

export interface SettingsNavMatch {
    item: SettingsNavItem;
    row: string | null;
}

export interface SettingsNavGroup {
    id: string;
    label: string;
    matches: SettingsNavMatch[];
}

export function settingsNavGroups({ canOperate, query }: { canOperate: boolean; query: string }) {
    const needle = query.trim().toLowerCase();
    return settingsNavSections.flatMap((section) => {
        const matches = section.itemIds.flatMap((id) => {
            const item = settingsNavItems.find((candidate) => candidate.id === id);
            if (!item || (item.access === 'operator' && !canOperate)) {
                return [];
            }
            return matchItem(item, needle);
        });
        const group = { id: section.id, label: section.label, matches } satisfies SettingsNavGroup;
        return matches.length > 0 ? [group] : [];
    });
}

function matchItem(item: SettingsNavItem, needle: string) {
    const titleMatches = needle.length === 0 || startsWord(item.label, needle);
    const row = titleMatches
        ? null
        : (item.rows.find((candidate) => startsWord(candidate, needle)) ?? null);
    const matches: SettingsNavMatch[] = titleMatches || row ? [{ item, row }] : [];
    return matches;
}

function startsWord(text: string, needle: string) {
    const normalized = text.toLowerCase();
    return normalized.startsWith(needle) || normalized.includes(` ${needle}`);
}
