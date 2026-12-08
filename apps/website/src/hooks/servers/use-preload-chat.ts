import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import * as React from 'react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';
import { serverRouteModules } from '../../routes/app/server-route-modules.ts';
import { chatMessagesQueryKey, chatMessagesQueryOptions } from './use-chat-messages.ts';

type HausUtils = ReturnType<typeof hausTrpc.useUtils>;

export function usePreloadChat(serverId: string, chatId: string | undefined) {
    const utils = hausTrpc.useUtils();
    const queryClient = useQueryClient();

    const preload = React.useCallback(() => {
        void serverRouteModules.chat().catch(() => undefined);
        if (!chatId) {
            return;
        }
        void preloadChatReads({ chatId, queryClient, serverId, utils });
        void utils.chat.engagements.prefetch(
            { chatId, serverId },
            { staleTime: Number.POSITIVE_INFINITY }
        );
    }, [chatId, queryClient, serverId, utils]);

    const focusRef = React.useCallback(
        (element: HTMLDivElement | null) => {
            element?.addEventListener('focus', preload);
            return () => element?.removeEventListener('focus', preload);
        },
        [preload]
    );

    return { focusRef, preload };
}

export function preloadChatReads({
    chatId,
    queryClient,
    serverId,
    utils,
}: {
    chatId: string;
    queryClient: QueryClient;
    serverId: string;
    utils: Pick<HausUtils, 'chat' | 'client'>;
}) {
    return Promise.all([
        utils.chat.get.prefetch({ chatId, serverId }, queryPolicy.syncedSnapshot),
        queryClient.prefetchInfiniteQuery(
            chatMessagesQueryOptions({ client: utils.client, queryClient }, serverId, chatId)
        ),
    ]);
}

export function hasCachedChatReads(
    queryClient: QueryClient,
    utils: Pick<HausUtils, 'chat' | 'client'>,
    serverId: string,
    chatId: string
) {
    return (
        utils.chat.get.getData({ chatId, serverId }) !== undefined &&
        queryClient.getQueryData(chatMessagesQueryKey(serverId, chatId)) !== undefined
    );
}
