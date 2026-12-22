import type { Chat } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { changeItem, shown } from '../../lib/instant-write.ts';

export function channelShown(serverId: string, chatId: string, change: (chat: Chat) => Chat) {
    const inList = (chats: Chat[]) => changeItem(chats, (chat) => chat.id === chatId, change);

    return [
        shown(hausTrpc.chat.list, { serverId }, inList),
        shown(hausTrpc.chat.listArchived, { serverId }, inList),
        shown(hausTrpc.chat.get, { chatId, serverId }, change),
    ];
}
