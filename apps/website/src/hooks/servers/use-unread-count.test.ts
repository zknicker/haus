import { expect, test } from 'bun:test';
import { countFollowedTaskPreviews, countUnreadChats } from './use-unread-count.ts';

test('the dock badge counts each Chat with unread messages once', () => {
    expect(countUnreadChats([{ unreadCount: 0 }, { unreadCount: 3 }, { unreadCount: 1 }])).toBe(2);
});

test('the dock badge excludes archived Tasks and plain Chat previews', () => {
    const task = {
        archivedAt: null,
        projectId: 'cht_lit',
        shortId: 'abc123',
        taskId: 'tsk_1',
        title: 'Review',
    };
    const archived = { ...task, archivedAt: '2026-12-16T12:00:00Z' };
    const previews = [{ task: null }, { task: archived }];
    expect(countFollowedTaskPreviews({ previews })).toBe(0);
    expect(countFollowedTaskPreviews({ previews: [...previews, { task }] })).toBe(1);
});
