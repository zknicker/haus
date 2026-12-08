import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import * as React from 'react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import {
    type ChatMessageEntry,
    chatMessageQueryOptions,
    ensureChatMessageDefaults,
} from './chat-message-entities.ts';

export const ChatMessageSubscriptionContext = React.createContext(true);

export function useChatMessage(
    serverId: string,
    chatId: string,
    messageId: string,
    { enabled = true }: { enabled?: boolean } = {}
): ChatMessageEntry | undefined {
    const queryClient = useQueryClient();
    const { client } = hausTrpc.useUtils();
    const subscribed = enabled ? React.use(ChatMessageSubscriptionContext) : false;
    ensureChatMessageDefaults(queryClient);
    const { data } = useQuery({
        ...chatMessageQueryOptions(client, { chatId, messageId, serverId }),
        enabled,
        subscribed,
    });
    return data;
}

export function useChatMessageEntries(
    targets: readonly { chatId: string; messageId: string; serverId: string }[]
): readonly (ChatMessageEntry | undefined)[] {
    const queryClient = useQueryClient();
    const { client } = hausTrpc.useUtils();
    const subscribed = React.use(ChatMessageSubscriptionContext);
    ensureChatMessageDefaults(queryClient);
    return useQueries({
        combine: (results) => results.map((result) => result.data),
        queries: targets.map((target) => chatMessageQueryOptions(client, target)),
        subscribed,
    });
}
