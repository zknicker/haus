import type { QueryClient } from '@tanstack/react-query';
import { getQueryKey } from '@trpc/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';

type ReadUtils = Pick<ReturnType<typeof hausTrpc.useUtils>, 'chat'>;

export const localReadSettleMs = 1000;

const pendingReads = new WeakMap<QueryClient, Set<string>>();

export function patchLocalChatRead({
    chatId,
    queryClient,
    sequence,
    serverId,
    utils,
}: {
    chatId: string;
    queryClient: QueryClient;
    sequence: number;
    serverId: string;
    utils: ReadUtils;
}): boolean {
    const key = { serverId };
    const chats = utils.chat.list.getData(key);
    const chat = chats?.find((entry) => entry.id === chatId);
    if (!(chats && chat && chat.unreadCount > 0 && sequence >= chat.lastMessageSequence)) {
        return false;
    }
    void queryClient.cancelQueries({ queryKey: listQueryKey(serverId) });
    utils.chat.list.setData(
        key,
        chats.map((entry) => (entry.id === chatId ? { ...entry, unreadCount: 0 } : entry))
    );
    pending(queryClient).add(readKey(serverId, chatId));
    return true;
}

export function settleLocalChatRead({
    chatId,
    queryClient,
    serverId,
    utils,
}: {
    chatId: string;
    queryClient: QueryClient;
    serverId: string;
    utils: ReadUtils;
}) {
    if (pending(queryClient).delete(readKey(serverId, chatId))) {
        void utils.chat.list.invalidate({ serverId });
    }
}

export function readChangesUnreadList({
    chatId,
    queryClient,
    serverId,
    utils,
}: {
    chatId: string;
    queryClient: QueryClient;
    serverId: string;
    utils: ReadUtils;
}): boolean {
    if (pending(queryClient).delete(readKey(serverId, chatId))) {
        return true;
    }
    if (queryClient.isFetching({ queryKey: listQueryKey(serverId) }) > 0) {
        return true;
    }
    const chats = utils.chat.list.getData({ serverId });
    return !chats || (chats.find((chat) => chat.id === chatId)?.unreadCount ?? 1) > 0;
}

function listQueryKey(serverId: string) {
    return getQueryKey(hausTrpc.chat.list, { serverId }, 'query');
}

function pending(queryClient: QueryClient): Set<string> {
    let marks = pendingReads.get(queryClient);
    if (!marks) {
        marks = new Set();
        pendingReads.set(queryClient, marks);
    }
    return marks;
}

function readKey(serverId: string, chatId: string) {
    return `${serverId}:${chatId}`;
}
