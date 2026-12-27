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

export function useChatNavigationEntry(serverId: string, chatId: string) {
    const select = React.useCallback(
        (chats: Chat[]) => {
            const chat = chats.find((entry) => entry.id === chatId);
            return (
                chat
                    ? {
                          id: chat.id,
                          kind: chat.kind,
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
    'id' | 'kind' | 'name' | 'peerAgentDisplayName' | 'peerAgentId' | 'serverId' | 'unreadCount'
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
