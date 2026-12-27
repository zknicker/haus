import { hausTrpc } from '../../lib/haus-server.tsx';

export function useChannelCreate() {
    const { chat: chats } = hausTrpc.useUtils();

    return hausTrpc.chat.createChannel.useMutation({
        onSuccess: ({ chat }) => {
            const { id: chatId, serverId } = chat;
            chats.get.setData({ chatId, serverId }, chat);
            void chats.list.invalidate({ serverId });
        },
    });
}
