import { expect, test } from 'bun:test';
import type { Chat } from '@haus/api';
import { chatsToWarm } from './use-idle-warming.ts';

test('warms unread Chats first, then the most recently active, without repeats', () => {
    const chats = [
        chat('quiet', '2026-10-01T00:00:00Z', 0),
        chat('unread_old', '2026-09-01T00:00:00Z', 3),
        chat('recent', '2026-10-07T00:00:00Z', 0),
        chat('unread_recent', '2026-10-06T00:00:00Z', 1),
        chat('never', null, 0),
    ];

    const warmed = (count: number) => chatsToWarm(chats, count).map(({ id }) => id);
    expect(warmed(2)).toEqual(['unread_recent', 'unread_old', 'recent']);
    expect(warmed(10)).toEqual(['unread_recent', 'unread_old', 'recent', 'quiet', 'never']);
});

function chat(id: string, lastActivityAt: string | null, unreadCount: number) {
    return {
        archivedAt: null,
        archivedByUserId: null,
        captainChat: null,
        color: null,
        createdAt: '2026-01-01T00:00:00Z',
        description: null,
        icon: null,
        id,
        isAll: false,
        kind: 'channel',
        lastActivityAt,
        lastMessage: null,
        lastMessageSequence: 0,
        name: id,
        participantAgentIds: [],
        participantUserIds: [],
        peerAgentDisplayName: null,
        peerAgentId: null,
        peerAgentRetired: false,
        peerUserId: null,
        serverId: 'srv_one',
        unreadCount,
    } satisfies Chat;
}
