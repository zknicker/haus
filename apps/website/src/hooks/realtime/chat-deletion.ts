import type { QueryClient } from '@tanstack/react-query';
import { getQueryKey } from '@trpc/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';
import type { TargetedReadCoalescer } from '../../lib/targeted-read-coalescer.ts';
import { runChatLoss } from '../servers/server-loss.ts';

type ChatReadsCoalescer = Pick<TargetedReadCoalescer, 'invalidate' | 'purgeChat'>;

export function applyChatDeletion({
    chatId,
    coalescer,
    queryClient,
    serverId,
}: {
    chatId: string;
    coalescer: ChatReadsCoalescer;
    queryClient: QueryClient;
    serverId: string;
}) {
    void runChatLoss({ chatId, coalescer, queryClient, serverId });
    invalidateChatLifecycleReads(coalescer, serverId, chatId);
}

export function invalidateChatLifecycleReads(
    coalescer: Pick<TargetedReadCoalescer, 'invalidate'>,
    serverId: string,
    chatId?: string
) {
    coalescer.invalidate({ queryKey: getQueryKey(hausTrpc.chat.list, { serverId }) });
    coalescer.invalidate({ queryKey: getQueryKey(hausTrpc.chat.listArchived, { serverId }) });
    coalescer.invalidate({
        queryKey: getQueryKey(hausTrpc.chat.get, chatId ? { chatId, serverId } : { serverId }),
    });
    coalescer.invalidate({ queryKey: getQueryKey(hausTrpc.agent.chats, { serverId }) });
    coalescer.invalidate({ queryKey: getQueryKey(hausTrpc.chat.unreadPreviews, { serverId }) });
}
