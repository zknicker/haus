import { expect, test } from 'bun:test';
import { taskTurnNotificationText } from './task-turn-notification-text.ts';

const task = { shortId: 'ab12cd34', title: 'Fix the login redirect' };

test('a finished Task turn names the Task, quotes its last message and opens it', () => {
    expect(
        taskTurnNotificationText({
            message: { content: '**Done.**\nTests pass.' },
            reason: 'task-finished',
            slug: 'hq',
            task,
        })
    ).toEqual({
        body: 'Done. Tests pass.',
        path: '/s/hq/tasks/ab12cd34',
        title: 'Fix the login redirect',
    });
    expect(
        taskTurnNotificationText({
            message: { content: '' },
            reason: 'task-finished',
            slug: 'hq',
            task,
        }).body
    ).toBe('Finished');
});

test('a failed Task turn says so, whatever it posted first', () => {
    for (const message of [null, { content: 'Looking into it' }]) {
        expect(
            taskTurnNotificationText({ message, reason: 'task-failed', slug: 'hq', task }).body
        ).toBe('Run failed');
    }
});
