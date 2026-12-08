import type { ChatMessageEntity, ChatMessageInput, TaskPreview } from '@haus/api';
import { notifyManager, type Query, type QueryClient, type QueryKey } from '@tanstack/react-query';
import { getQueryKey } from '@trpc/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';
import type { ChatMessagePage } from './chat-message-layout.ts';

export type { ChatMessageEntity } from '@haus/api';

export type ChatMessageEntry = ChatMessageEntity | null;

export const chatMessageFamilyKey: QueryKey = getQueryKey(hausTrpc.chat.message);

export const chatMessageEntityDefaults = {
    gcTime: 30 * 60 * 1000,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    staleTime: Number.POSITIVE_INFINITY,
} as const;

const registered = new WeakSet<QueryClient>();

export function ensureChatMessageDefaults(queryClient: QueryClient) {
    if (registered.has(queryClient)) {
        return;
    }
    registered.add(queryClient);
    queryClient.setQueryDefaults(chatMessageFamilyKey, chatMessageEntityDefaults);
}

export function chatMessageQueryKey(serverId: string, chatId: string, messageId: string) {
    return getQueryKey(hausTrpc.chat.message, { chatId, messageId, serverId }, 'query');
}

export function chatMessageQueryOptions(
    client: ReturnType<typeof hausTrpc.createClient>,
    input: ChatMessageInput
) {
    return {
        queryFn: ({ signal }: { signal: AbortSignal }): Promise<ChatMessageEntry> =>
            client.chat.message.query(input, { signal }),
        queryKey: chatMessageQueryKey(input.serverId, input.chatId, input.messageId),
    };
}

export function seedChatMessageEntities(queryClient: QueryClient, page: ChatMessagePage) {
    ensureChatMessageDefaults(queryClient);
    const tasksByOrigin = new Map<string, TaskPreview[]>();
    for (const task of page.tasks) {
        tasksByOrigin.set(task.originMessageId, [
            ...(tasksByOrigin.get(task.originMessageId) ?? []),
            task,
        ]);
    }
    notifyManager.batch(() => {
        for (const message of page.messages) {
            queryClient.setQueryData<ChatMessageEntry>(
                chatMessageQueryKey(message.serverId, message.chatId, message.id),
                { message, tasks: tasksByOrigin.get(message.id) ?? noTasks }
            );
        }
    });
}

const noTasks: TaskPreview[] = [];

export function readChatMessageEntity(
    queryClient: QueryClient,
    serverId: string,
    chatId: string,
    messageId: string
): ChatMessageEntry | undefined {
    return queryClient.getQueryData<ChatMessageEntry>(
        chatMessageQueryKey(serverId, chatId, messageId)
    );
}

export function chatMessageQueryInput(query: Pick<Query, 'queryKey'>): ChatMessageInput | null {
    const [path, options] = query.queryKey as [unknown, { input?: unknown } | undefined];
    if (
        !(Array.isArray(path) && path[0] === 'chat' && path[1] === 'message' && path.length === 2)
    ) {
        return null;
    }
    const input = options?.input as Partial<ChatMessageInput> | undefined;
    return typeof input?.serverId === 'string' &&
        typeof input.chatId === 'string' &&
        typeof input.messageId === 'string'
        ? { chatId: input.chatId, messageId: input.messageId, serverId: input.serverId }
        : null;
}

export function isChatMessageEntityOf(
    query: Pick<Query, 'queryKey'>,
    scope: { chatId?: string; serverId: string }
) {
    const input = chatMessageQueryInput(query);
    return (
        input !== null &&
        input.serverId === scope.serverId &&
        (scope.chatId === undefined || input.chatId === scope.chatId)
    );
}
