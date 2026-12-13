import type { Agent, Chat } from '@haus/api';

export function chatNavigationName(
    chat: Pick<Chat, 'kind' | 'name' | 'peerAgentDisplayName'>,
    agent: Pick<Agent, 'displayName'> | null
) {
    return chat.kind === 'channel'
        ? (chat.name ?? 'channel')
        : (agent?.displayName ?? chat.peerAgentDisplayName ?? 'DM');
}
