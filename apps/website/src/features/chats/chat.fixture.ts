import type { Chat } from '@haus/api';

export function testChat(overrides: Partial<Chat> = {}) {
    return {
        archivedAt: null,
        archivedByAgentId: null,
        archivedByUserId: null,
        captainChat: null,
        createdAt: '2026-07-29T12:00:00.000Z',
        id: 'chat_one',
        kind: 'channel',
        lastActivityAt: null,
        lastMessage: null,
        lastMessageSequence: 0,
        name: 'planning',
        participantAgentIds: [],
        participantUserIds: [],
        peerAgentDisplayName: null,
        peerAgentId: null,
        peerAgentRetired: false,
        peerUserId: null,
        serverId: 'server_one',
        unreadCount: 0,
        ...overrides,
    } satisfies Chat;
}
