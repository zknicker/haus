import { hausTrpc } from '../../lib/haus-server.tsx';
import { useTargetedReadCoalescer } from '../../lib/targeted-read-coalescer.ts';

export function useChatMessageSend() {
    const coalescer = useTargetedReadCoalescer();

    return hausTrpc.chat.send.useMutation({
        onSuccess: ({ message }) => {
            coalescer.requestTail({
                chatId: message.chatId,
                sequence: message.sequence,
                serverId: message.serverId,
            });
        },
    });
}
