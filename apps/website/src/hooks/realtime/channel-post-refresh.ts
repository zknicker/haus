import type { QueryClient } from '@tanstack/react-query';
import type { TargetedReadCoalescer } from '../../lib/targeted-read-coalescer.ts';
import { type ChatMessageEntry, chatMessageFamilyKey } from '../servers/chat-message-entities.ts';

export function refreshPostsLinkingTo({
    chatId,
    coalescer,
    queryClient,
    serverId,
}: {
    chatId: string;
    coalescer: Pick<TargetedReadCoalescer, 'noteMessageAnnotated'>;
    queryClient: QueryClient;
    serverId: string;
}) {
    const entries = queryClient.getQueriesData<ChatMessageEntry>({
        queryKey: chatMessageFamilyKey,
    });
    for (const [, entry] of entries) {
        const message = entry?.message;
        if (
            message?.serverId === serverId &&
            message.channelPosts.some((post) => post.chatId === chatId)
        ) {
            coalescer.noteMessageAnnotated({
                chatId: message.chatId,
                messageId: message.id,
                serverId,
            });
        }
    }
}
