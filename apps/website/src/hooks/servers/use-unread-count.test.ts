import { expect, test } from 'bun:test';
import { countFollowedTaskPreviews, countUnreadChats } from './use-unread-count.ts';

test('the dock badge counts each Chat with unread messages once', () => {
    expect(countUnreadChats([{ unreadCount: 0 }, { unreadCount: 3 }, { unreadCount: 1 }])).toBe(2);
});

test('the dock badge counts Task previews without double counting Chats', () => {
    const task = {
        archivedAt: null,
        projectId: 'cht_lit',
        shortId: 'abc123',
        taskId: 'tsk_1',
        title: 'Review',
    };
    const previews = [{ task: null }, { task }];
    expect(countFollowedTaskPreviews({ previews })).toBe(1);
});
