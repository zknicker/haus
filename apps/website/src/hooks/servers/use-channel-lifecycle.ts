import type { Chat } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { removeItem, shown, useInstantWrite } from '../../lib/instant-write.ts';
import { projectShown } from '../projects/project-shown.ts';

export function useChannelArchived() {
    const { chat, claim, client } = hausTrpc.useUtils();
    const { error, write } = useInstantWrite('inline');

    return {
        error,
        setArchived: async (
            { id: chatId, serverId }: Pick<Chat, 'id' | 'serverId'>,
            archived: boolean
        ) => {
            const outcome = await write<unknown>({
                field: 'archived',
                record: `chat:${chatId}`,
                send: () =>
                    archived
                        ? client.chat.archiveChannel.mutate({ chatId, serverId })
                        : client.chat.unarchiveChannel.mutate({ chatId, serverId }),
                shows: channelArchivedShown(
                    { archived, chatId, serverId },
                    [
                        chat.get.getData({ chatId, serverId }),
                        ...(chat.list.getData({ serverId }) ?? []),
                        ...(chat.listArchived.getData({ serverId }) ?? []),
                    ].find((candidate) => candidate?.id === chatId)
                ),
            });
            if (outcome.saved) {
                void chat.search.invalidate({ serverId });
                void claim.list.invalidate({ serverId }, { refetchType: 'all' });
            }
            return outcome;
        },
    };
}

export function useChannelDelete() {
    const utils = hausTrpc.useUtils();
    return hausTrpc.chat.deleteChannel.useMutation({
        onSettled: async (_receipt, _error, { chatId, serverId }) => {
            await Promise.all([
                utils.chat.get.invalidate({ chatId, serverId }),
                utils.chat.list.invalidate({ serverId }),
                utils.chat.listArchived.invalidate({ serverId }),
                utils.chat.search.invalidate({ serverId }),
                utils.claim.list.invalidate({ serverId }, { refetchType: 'all' }),
                utils.project.list.invalidate({ serverId }),
            ]);
        },
    });
}

function channelArchivedShown(
    { archived, chatId, serverId }: { archived: boolean; chatId: string; serverId: string },
    channel: Chat | undefined
) {
    const archivedAt = archived ? new Date().toISOString() : null;
    const listed = (inList: boolean) => (chats: Chat[]) => {
        const others = removeItem(chats, ({ id }) => id === chatId);
        if (!(inList && channel)) {
            return others;
        }
        const isLater = ({ lastActivityAt }: Chat) =>
            (lastActivityAt ?? '') >= (channel.lastActivityAt ?? '');
        return [
            ...others.filter(isLater),
            { ...channel, archivedAt },
            ...others.filter((chat) => !isLater(chat)),
        ];
    };

    return [
        shown(hausTrpc.chat.get, { chatId, serverId }, (chat) => ({ ...chat, archivedAt })),
        shown(hausTrpc.chat.list, { serverId }, listed(!archived)),
        shown(hausTrpc.chat.listArchived, { serverId }, listed(archived)),
        projectShown(serverId, chatId, (project) => ({ ...project, archived })),
    ];
}
