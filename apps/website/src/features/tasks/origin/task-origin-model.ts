import type { Agent, Chat, ChatMessage } from '@haus/api';
import type { HumanDirectory } from '../../servers/human-identity.ts';

export interface TaskOriginSummary {
    author: { avatarUrl: string | null; name: string };
    open: () => void;
    place: string;
}

export function originPlace(
    chat: Pick<Chat, 'kind' | 'name' | 'peerAgentId'> | undefined,
    agents: readonly Pick<Agent, 'displayName' | 'id'>[]
) {
    if (chat?.kind === 'channel') {
        return `#${chat.name ?? 'channel'}`;
    }
    if (chat?.kind === 'captain') {
        const captain = agents.find((agent) => agent.id === chat.peerAgentId);
        return captain ? `${captain.displayName}’s Captain chat` : 'Captain chat';
    }
    return chat ? 'DM' : 'Chat';
}

export function originAuthor(
    author: ChatMessage['author'],
    agents: readonly Pick<Agent, 'avatarUrl' | 'displayName' | 'id'>[],
    humans: Pick<HumanDirectory, 'avatarUrl' | 'member' | 'name'>
) {
    if (author.kind === 'agent') {
        const agent = agents.find((candidate) => candidate.id === author.agentId);
        return {
            avatarUrl: agent?.avatarUrl ?? author.profile?.avatarUrl ?? null,
            name: agent?.displayName ?? author.profile?.displayName ?? 'Captain',
        } satisfies TaskOriginSummary['author'];
    }
    const member = humans.member(author.userId);
    return {
        avatarUrl: humans.avatarUrl(author.userId) ?? author.profile?.avatarUrl ?? null,
        name: member
            ? humans.name(author.userId)
            : (author.profile?.displayName ?? humans.name(author.userId)),
    } satisfies TaskOriginSummary['author'];
}
