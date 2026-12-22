import { useChatMessageSend } from '../servers/use-chat-message-send.ts';

export function useSendToTask({ chatId, serverId }: { chatId: string; serverId: string }) {
    const { isPending, isSuccess, mutate } = useChatMessageSend();
    return {
        isPending,
        isSent: isSuccess,
        send: (content: string, onError: () => void) =>
            mutate(
                { attachmentIds: [], chatId, content, nonce: crypto.randomUUID(), serverId },
                { onError }
            ),
    };
}
