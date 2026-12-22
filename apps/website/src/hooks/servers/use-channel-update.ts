import type { Chat, ProjectUpdateInput } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { savedOrThrow, useInstantWrite } from '../../lib/instant-write.ts';
import { projectShown } from '../projects/project-shown.ts';
import { channelShown } from './channel-shown.ts';

type ChannelChange = Omit<ProjectUpdateInput, 'chatId' | 'serverId'>;

export function useChannelUpdate({ id: chatId, isAll, serverId }: Chat) {
    const { chat, client } = hausTrpc.useUtils();
    const { error, reset, write } = useInstantWrite('inline');

    return {
        error,
        reset,
        update: async (change: ChannelChange) => {
            const { key, ...inChat } = change;
            const target = { ...inChat, chatId, serverId };
            await savedOrThrow(
                write<unknown>({
                    field: Object.keys(change).join(),
                    record: `chat:${chatId}`,
                    send: () =>
                        isAll
                            ? client.chat.updateAllChannel.mutate(target)
                            : client.project.update.mutate({ ...target, key }),
                    shows: [
                        ...channelShown(serverId, chatId, (current) => ({ ...current, ...inChat })),
                        projectShown(serverId, chatId, (project) => ({
                            ...project,
                            key: key ?? project.key,
                            name: change.name ?? project.name,
                        })),
                    ],
                })
            );
            void chat.mentionOptions.invalidate({ chatId, serverId });
        },
    };
}
