import type { Chat } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { savedOrThrow, useInstantWrite } from '../../lib/instant-write.ts';
import { channelShown } from './channel-shown.ts';

export function useChannelRename({ id: chatId, serverId }: Pick<Chat, 'id' | 'serverId'>) {
    const { chat, client } = hausTrpc.useUtils();
    const { error, write } = useInstantWrite('inline');

    return {
        error,
        rename: async (name: string) => {
            await savedOrThrow(
                write({
                    field: 'name',
                    record: `chat:${chatId}`,
                    send: () => client.chat.renameChannel.mutate({ chatId, name, serverId }),
                    shows: channelShown(serverId, chatId, (channel) => ({ ...channel, name })),
                })
            );
            void chat.mentionOptions.invalidate({ serverId });
        },
    };
}
