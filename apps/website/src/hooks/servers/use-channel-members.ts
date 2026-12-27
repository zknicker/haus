import type { Chat } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { type InstantWriteFailure, useInstantWrite } from '../../lib/instant-write.ts';
import { channelShown } from './channel-shown.ts';

export interface ChannelMemberIds {
    agentIds: readonly string[];
    userIds: readonly string[];
}

type Channel = Pick<Chat, 'id' | 'serverId'>;

export function useChannelMembers(failure: InstantWriteFailure) {
    const { client } = hausTrpc.useUtils();
    const { error, write } = useInstantWrite(failure);

    return {
        add: ({ id: chatId, serverId }: Channel, { agentIds, userIds }: ChannelMemberIds) =>
            write({
                field: memberField([...agentIds, ...userIds]),
                record: `chat:${chatId}`,
                send: () =>
                    client.chat.addChannelMembers.mutate({
                        agentIds: [...agentIds],
                        chatId,
                        serverId,
                        userIds: [...userIds],
                    }),
                shows: channelShown(serverId, chatId, (channel) => ({
                    ...channel,
                    participantAgentIds: withIds(channel.participantAgentIds, agentIds),
                    participantUserIds: withIds(channel.participantUserIds, userIds),
                })),
            }),
        error,
        remove: (
            { id: chatId, serverId }: Channel,
            member: { agentId: string } | { userId: string }
        ) => {
            const id = 'agentId' in member ? member.agentId : member.userId;
            return write({
                field: memberField([id]),
                record: `chat:${chatId}`,
                send: () => client.chat.removeChannelMember.mutate({ ...member, chatId, serverId }),
                shows: channelShown(serverId, chatId, (channel) => ({
                    ...channel,
                    participantAgentIds: channel.participantAgentIds.filter(
                        (agentId) => agentId !== id
                    ),
                    participantUserIds: channel.participantUserIds.filter(
                        (userId) => userId !== id
                    ),
                })),
            });
        },
    };
}

function memberField(ids: readonly string[]) {
    return `member:${ids.join()}`;
}

function withIds(current: readonly string[], added: readonly string[]) {
    return [...new Set([...current, ...added])];
}
