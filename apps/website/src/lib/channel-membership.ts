import type { Chat } from '@haus/api';
import { parseAgentReferenceTarget, parseUserReferenceTarget } from '@haus/api/rich-references';

export type ChannelMembers = Pick<Chat, 'participantAgentIds' | 'participantUserIds'>;

export function isChannelMember(
    chat: Pick<Chat, 'participantUserIds'>,
    userId: string | undefined
) {
    return userId !== undefined && chat.participantUserIds.includes(userId);
}

export function canPostIn(
    chat: Pick<Chat, 'kind' | 'participantUserIds'>,
    userId: string | undefined
) {
    return chat.kind !== 'channel' || isChannelMember(chat, userId);
}

export function mentionedOutsiders(
    channel: ChannelMembers,
    mentions: readonly { id: string; kind: string }[]
) {
    return {
        agentIds: targets(mentions, 'agent', parseAgentReferenceTarget).filter(
            (id) => !channel.participantAgentIds.includes(id)
        ),
        userIds: targets(mentions, 'user', parseUserReferenceTarget).filter(
            (id) => !channel.participantUserIds.includes(id)
        ),
    };
}

function targets(
    mentions: readonly { id: string; kind: string }[],
    kind: 'agent' | 'user',
    parse: (target: string) => string | null
) {
    const ids = mentions.flatMap((mention) =>
        mention.kind === kind ? (parse(mention.id) ?? []) : []
    );
    return [...new Set(ids)];
}
