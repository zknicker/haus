import { hausTrpc } from '../../lib/haus-server.tsx';

export function useDmEnsure(onOpenChat: (chatId: string) => void) {
    const utils = hausTrpc.useUtils();

    return hausTrpc.chat.ensureDm.useMutation({
        onSuccess: (chat) => {
            void utils.chat.list.invalidate({ serverId: chat.serverId });
            onOpenChat(chat.id);
        },
    });
}
