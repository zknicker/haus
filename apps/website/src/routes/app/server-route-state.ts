import type { Chat } from '@haus/api';
import { resolveEntryChat } from '../../features/servers/server-choice.ts';
import {
    serverChatRoute,
    serverRoute,
    serverSettingsRoute,
} from '../../features/servers/server-routes.ts';
import type { SettingsRouteTab } from '../../features/settings/layout/navigation.ts';

export type AppSection =
    | 'activity'
    | 'agent'
    | 'artifacts'
    | 'chat'
    | 'issues'
    | 'search'
    | 'settings'
    | 'tasks';

export function resolveSidebarPage(active: AppSection) {
    return active === 'settings' ? 'settings' : 'server';
}

export function resolveChatSectionRoute(chats: Chat[], lastChatId: string | null, slug: string) {
    const chat = resolveEntryChat(chats, lastChatId);
    return chat ? serverChatRoute(slug, chat.id) : serverRoute(slug);
}

export function resolveActiveSection(pathname: string, slug: string) {
    const suffix = pathname.slice(serverRoute(slug).length);
    if (suffix.startsWith('/artifacts')) {
        return 'artifacts' satisfies AppSection;
    }
    if (suffix.startsWith('/agents/')) {
        return 'agent' satisfies AppSection;
    }
    if (suffix.startsWith('/members')) {
        return 'settings' satisfies AppSection;
    }
    if (suffix.startsWith('/computers')) {
        return 'settings' satisfies AppSection;
    }
    if (suffix.startsWith('/settings')) {
        return 'settings' satisfies AppSection;
    }
    if (suffix.startsWith('/issues')) {
        return 'issues' satisfies AppSection;
    }
    if (suffix.startsWith('/tasks') || suffix.startsWith('/pulls/')) {
        return 'tasks' satisfies AppSection;
    }
    if (suffix.startsWith('/activity')) {
        return 'activity' satisfies AppSection;
    }
    if (suffix.startsWith('/search')) {
        return 'search' satisfies AppSection;
    }
    return 'chat' satisfies AppSection;
}

export function resolveSelectedChatId(pathname: string, slug: string) {
    const prefix = `${serverRoute(slug)}/chats/`;
    return pathname.startsWith(prefix)
        ? decodeURIComponent(pathname.slice(prefix.length))
        : undefined;
}

export function resolveSelectedCaptainId(pathname: string, slug: string) {
    const prefix = `${serverRoute(slug)}/captain/`;
    return pathname.startsWith(prefix)
        ? decodeURIComponent(pathname.slice(prefix.length))
        : undefined;
}

export function resolveSettingsSection(pathname: string, slug: string) {
    const prefix = `${serverSettingsRoute(slug)}/`;
    if (!pathname.startsWith(prefix)) {
        return undefined;
    }
    const section = decodeURIComponent(pathname.slice(prefix.length)).split('/')[0];
    return (section ? (section as SettingsRouteTab) : undefined) satisfies
        | SettingsRouteTab
        | undefined;
}
