import { hausTrpc } from '../../lib/haus-server.tsx';
import { useTargetedReadCoalescer } from '../../lib/targeted-read-coalescer.ts';
import { freshReactions } from './fresh-reactions.ts';

export function useChatMessageReaction() {
    const utils = hausTrpc.useUtils();
    const coalescer = useTargetedReadCoalescer();

    return hausTrpc.chat.react.useMutation({
        onMutate: (input) => {
            if (input.remove) {
                freshReactions.dropPending(input.messageId, input.emoji);
            } else {
                freshReactions.addPending(input.messageId, input.emoji, Date.now());
            }
        },
        onError: (_error, input) => {
            freshReactions.dropPending(input.messageId, input.emoji);
        },
        onSuccess: (result, input) => {
            coalescer.noteMessageAnnotated({
                chatId: result.message.chatId,
                messageId: result.message.id,
                serverId: input.serverId,
            });
            void utils.chat.search.invalidate({ serverId: input.serverId });
            void utils.claim.list.invalidate({ serverId: input.serverId }, { refetchType: 'all' });
        },
    });
}
