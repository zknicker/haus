import { expect, test } from 'bun:test';
import { testChat } from '../../features/chats/chat.fixture.ts';
import { chatsToWarm } from './use-idle-warming.ts';

test('warms unread Chats first, then the most recently active, without repeats', () => {
    const chats = [
        chat('quiet', '2026-10-01T00:00:00Z', 0),
        chat('unread_old', '2026-09-01T00:00:00Z', 3),
        chat('recent', '2026-10-07T00:00:00Z', 0),
        chat('unread_recent', '2026-10-06T00:00:00Z', 1),
        chat('never', null, 0),
    ];

    const warmed = (count: number) => chatsToWarm(chats, 'usr_pat', count).map(({ id }) => id);
    expect(warmed(2)).toEqual(['unread_recent', 'unread_old', 'recent']);
    expect(warmed(10)).toEqual(['unread_recent', 'unread_old', 'recent', 'quiet', 'never']);
});

test('leaves channels the person has not joined cold', () => {
    const outside = testChat({ id: 'cht_outside', participantUserIds: ['usr_sam'] });
    const dm = testChat({ id: 'cht_dm', kind: 'dm', name: null });
    expect(chatsToWarm([outside, dm], 'usr_pat', 10).map(({ id }) => id)).toEqual(['cht_dm']);
});

function chat(id: string, lastActivityAt: string | null, unreadCount: number) {
    return testChat({ id, lastActivityAt, name: id, participantUserIds: ['usr_pat'], unreadCount });
}
