import type { Chat } from '@haus/api';
import * as React from 'react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useChats(serverId: string | undefined) {
    return hausTrpc.chat.list.useQuery(
        { serverId: serverId ?? '' },
        { ...queryPolicy.syncedSnapshot, enabled: serverId !== undefined }
    );
}

export function useListedChat(serverId: string, chatId: string, needed = true) {
    const select = React.useCallback(
        (chats: Chat[]) => (needed ? chats.find((chat) => chat.id === chatId) : undefined),
        [chatId, needed]
    );
    return hausTrpc.chat.list.useQuery({ serverId }, { ...queryPolicy.syncedSnapshot, select })
        .data;
}

export function useChatListSelection<T>(serverId: string, select: (chats: Chat[]) => T) {
    return hausTrpc.chat.list.useQuery({ serverId }, { ...queryPolicy.syncedSnapshot, select })
        .data;
}

export function useChatNavigationLayout(serverId: string) {
    return useChatListSelection(serverId, selectNavigationLayout) ?? noLayout;
}

export interface ChatNavigationLayout {
    agentDmChatIds: Readonly<Record<string, string>>;
    allChannelId: string | undefined;
    channelIds: readonly string[];
    projectIds: readonly string[];
    humanDmIds: readonly string[];
}

export function useChatNavigationEntry(serverId: string, chatId: string) {
    const select = React.useCallback(
        (chats: Chat[]) => {
            const chat = chats.find((entry) => entry.id === chatId);
            return (
                chat
                    ? {
                          color: chat.color,
                          icon: chat.icon,
                          id: chat.id,
                          kind: chat.kind,
                          lastActivityAt: chat.lastActivityAt,
                          name: chat.name,
                          peerAgentDisplayName: chat.peerAgentDisplayName,
                          peerAgentId: chat.peerAgentId,
                          serverId: chat.serverId,
                          unreadCount: chat.unreadCount,
                      }
                    : undefined
            ) satisfies ChatNavigationEntry | undefined;
        },
        [chatId]
    );
    return useChatListSelection(serverId, select);
}

export type ChatNavigationEntry = Pick<
    Chat,
    | 'color'
    | 'icon'
    | 'id'
    | 'kind'
    | 'lastActivityAt'
    | 'name'
    | 'peerAgentDisplayName'
    | 'peerAgentId'
    | 'serverId'
    | 'unreadCount'
>;

export function useAgentDmEntry(serverId: string, agentId: string) {
    const select = React.useCallback(
        (chats: Chat[]) => {
            const chat = chats.find(
                (entry) => entry.kind === 'captain' && entry.peerAgentId === agentId
            );
            return (
                chat ? { id: chat.id, unreadCount: chat.unreadCount } : null
            ) satisfies AgentDmEntry | null;
        },
        [agentId]
    );
    return useChatListSelection(serverId, select) ?? null;
}

export interface AgentDmEntry {
    id: string;
    unreadCount: number;
}

export function useChatAppearances(serverId: string) {
    const [select] = React.useState(createAppearanceSelector);
    return (
        hausTrpc.chat.list.useQuery({ serverId }, { ...queryPolicy.syncedSnapshot, select }).data ??
        noChats
    );
}

const noChats: ReadonlyMap<string, Chat> = new Map();
const noLayout: ChatNavigationLayout = {
    agentDmChatIds: {},
    allChannelId: undefined,
    channelIds: [],
    humanDmIds: [],
    projectIds: [],
};

function selectNavigationLayout(chats: Chat[]) {
    const agentDmChatIds: Record<string, string> = {};
    for (const chat of chats) {
        if (chat.kind === 'captain' && chat.peerAgentId && !(chat.peerAgentId in agentDmChatIds)) {
            agentDmChatIds[chat.peerAgentId] = chat.id;
        }
    }
    const channels = chats.filter((chat) => chat.kind === 'channel');
    return {
        agentDmChatIds,
        allChannelId: channels.find((chat) => chat.isAll)?.id,
        channelIds: channels.map((chat) => chat.id),
        humanDmIds: chats
            .filter((chat) => chat.kind === 'dm' && !chat.peerAgentId)
            .map((chat) => chat.id),
        projectIds: channels.filter((chat) => !chat.isAll).map((chat) => chat.id),
    } satisfies ChatNavigationLayout;
}

function createAppearanceSelector() {
    let previous: { byId: Map<string, Chat>; key: string } | null = null;
    return (chats: Chat[]) => {
        const key = chats
            .map((chat) => `${chat.id}:${chat.color ?? ''}:${chat.icon ?? ''}`)
            .sort()
            .join('|');
        if (previous?.key !== key) {
            previous = { byId: new Map(chats.map((chat) => [chat.id, chat])), key };
        }
        return previous.byId;
    };
}
