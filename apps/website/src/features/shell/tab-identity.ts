import type { Agent, Chat } from '@haus/api';
import type { TabLocation } from '../../hooks/desktop-tabs/desktop-tabs-model.ts';
import type { BrowserTab } from '../../lib/desktop-browser.ts';
import type { AppSection } from '../../routes/app/server-route-state.ts';
import { settingsPageLabel } from '../settings/layout/navigation.ts';
import { parseTabPath } from './tab-path.ts';

export interface TabIdentity {
    label: string;
    mark: TabMark;
    place: string | null;
}

export type TabMark =
    | { kind: 'avatar'; name: string; src: string | null }
    | { kind: 'channel'; color: string | null; icon: string | null }
    | { kind: 'favicon'; loading: boolean; url: string | null }
    | {
          kind: 'glyph';
          glyph:
              | 'artifact'
              | 'files'
              | 'home'
              | 'inbox'
              | 'newTab'
              | 'pullRequest'
              | 'task'
              | AppSection;
      }
    | { kind: 'none' };

export type TabPage =
    | { kind: 'agent'; agentId: string }
    | {
          kind: 'artifact';
          shared: { artifactId: string; revisionId: string | null } | null;
          title: string | null;
      }
    | { kind: 'browser'; title: string; url: string; viewId: string }
    | { kind: 'chat'; chatId: string }
    | { kind: 'captain'; agentId: string }
    | { kind: 'files'; chatId: string }
    | { kind: 'home' }
    | { kind: 'inbox' }
    | { code: string; kind: 'issue' }
    | { kind: 'newTab' }
    | { kind: 'pullRequest'; name: string; repository: string }
    | { kind: 'section'; section: AppSection }
    | { kind: 'settings'; page: string }
    | { kind: 'task'; shortId: string };

export function parseTabPage(location: TabLocation) {
    if (location.kind === 'browser') {
        return {
            kind: 'browser',
            title: location.title,
            url: location.url,
            viewId: location.viewId,
        } satisfies TabPage;
    }
    if (location.kind === 'newTab') {
        return location;
    }
    return parseTabPath(location.path);
}

export interface TabIdentityRecords {
    agents: readonly Pick<Agent, 'avatarUrl' | 'displayName' | 'id'>[] | null;
    artifactTitle: string | null;
    browserTab: Pick<BrowserTab, 'faviconUrl' | 'loading' | 'title' | 'url'> | null;
    chats: readonly TabChat[] | null;
    taskTitle: string | null;
}

export type TabChat = Pick<
    Chat,
    'color' | 'icon' | 'id' | 'kind' | 'name' | 'peerAgentDisplayName' | 'peerAgentId'
>;

export function resolveTabIdentity(page: TabPage, records: TabIdentityRecords) {
    switch (page.kind) {
        case 'browser':
            return browserIdentity(page, records);
        case 'chat': {
            const chat = records.chats?.find((item) => item.id === page.chatId) ?? null;
            return (chat ? chatIdentity(chat, records) : pending) satisfies TabIdentity;
        }
        case 'captain':
            return agentIdentity(records, page.agentId, 'DM');
        case 'agent':
            return agentIdentity(records, page.agentId, null);
        case 'files':
            return chatChildIdentity(page, records);
        case 'artifact':
            return {
                label: page.title ?? records.artifactTitle ?? (page.shared ? '' : 'Workspace'),
                mark: { kind: 'glyph', glyph: 'artifact' },
                place: null,
            } satisfies TabIdentity;
        case 'settings':
            return {
                label: settingsPageLabel(page.page) ?? sectionLabels.settings,
                mark: { kind: 'glyph', glyph: 'settings' },
                place: null,
            } satisfies TabIdentity;
        case 'issue':
            return {
                label: page.code,
                mark: { kind: 'glyph', glyph: 'issues' },
                place: null,
            } satisfies TabIdentity;
        case 'pullRequest':
            return {
                label: page.name,
                mark: { kind: 'glyph', glyph: 'pullRequest' },
                place: page.repository,
            } satisfies TabIdentity;
        case 'task':
            return {
                label: records.taskTitle ?? page.shortId,
                mark: { kind: 'glyph', glyph: 'task' },
                place: records.taskTitle ? page.shortId : null,
            } satisfies TabIdentity;
        default:
            return glyphIdentity(page);
    }
}

function glyphIdentity(page: Extract<TabPage, { kind: 'home' | 'inbox' | 'newTab' | 'section' }>) {
    switch (page.kind) {
        case 'home':
            return {
                label: 'Home',
                mark: { kind: 'glyph', glyph: 'home' },
                place: null,
            } satisfies TabIdentity;
        case 'inbox':
            return {
                label: 'Inbox',
                mark: { kind: 'glyph', glyph: 'inbox' },
                place: null,
            } satisfies TabIdentity;
        case 'newTab':
            return fixedIdentities.newTab;
        case 'section':
            return {
                label: sectionLabels[page.section],
                mark: { kind: 'glyph', glyph: page.section },
                place: null,
            } satisfies TabIdentity;
    }
}

export function chatPlace(chat: Pick<Chat, 'kind' | 'name'>) {
    return chat.kind === 'channel' ? `#${chat.name ?? 'channel'}` : 'DM';
}

function browserIdentity(page: Extract<TabPage, { kind: 'browser' }>, records: TabIdentityRecords) {
    const live = records.browserTab;
    const url = live?.url || page.url;
    return {
        label: live?.title || page.title || url,
        mark: { kind: 'favicon', loading: live?.loading ?? false, url: live?.faviconUrl ?? null },
        place: url,
    } satisfies TabIdentity;
}

const fixedIdentities = {
    newTab: { label: 'New tab', mark: { kind: 'glyph', glyph: 'newTab' }, place: null },
} as const satisfies Record<'newTab', TabIdentity>;

const pending: TabIdentity = { label: '', mark: { kind: 'none' }, place: null };

const sectionLabels: Record<AppSection, string> = {
    artifacts: 'Drive',
    activity: 'Activity',
    agent: 'Captain',
    chat: 'Chat',
    issues: 'Work',
    search: 'Search',
    settings: 'Settings',
    tasks: 'Tasks',
};

function chatIdentity(chat: TabChat, records: TabIdentityRecords) {
    if (chat.kind === 'channel') {
        return {
            label: chat.name ?? 'Project',
            mark: { kind: 'channel', color: chat.color, icon: chat.icon },
            place: null,
        } satisfies TabIdentity;
    }
    const agent = chat.peerAgentId ? findAgent(records, chat.peerAgentId) : null;
    const label = agent?.displayName ?? chat.peerAgentDisplayName ?? chat.name ?? 'DM';
    return {
        label,
        mark: { kind: 'avatar', name: label, src: agent?.avatarUrl ?? null },
        place: 'DM',
    } satisfies TabIdentity;
}

function chatChildIdentity(page: Extract<TabPage, { kind: 'files' }>, records: TabIdentityRecords) {
    const chat = records.chats?.find((item) => item.id === page.chatId) ?? null;
    return {
        label: 'Attachments',
        mark: chat ? chatIdentity(chat, records).mark : { kind: 'glyph', glyph: 'files' },
        place: chat ? `${chatPlace(chat)} › attachments` : null,
    } satisfies TabIdentity;
}

function findAgent(records: TabIdentityRecords, agentId: string) {
    return records.agents?.find((agent) => agent.id === agentId) ?? null;
}

function avatar(agent: Pick<Agent, 'avatarUrl' | 'displayName'>) {
    return { kind: 'avatar', name: agent.displayName, src: agent.avatarUrl } satisfies TabMark;
}

function agentIdentity(records: TabIdentityRecords, agentId: string, place: string | null) {
    const agent = findAgent(records, agentId);
    return (
        agent ? { label: agent.displayName, mark: avatar(agent), place } : pending
    ) satisfies TabIdentity;
}
