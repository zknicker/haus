import { beforeEach, expect, test } from 'bun:test';
import {
    described,
    desktop,
    messageEvent,
    notifier,
    opened,
    resetDesktop,
    shown,
    turnEvent,
} from './message-notifier.fixture.ts';

beforeEach(resetDesktop);

test('a finished turn notifies who started the Task, a failed one who was steering it, once each', async () => {
    const subject = notifier();
    await subject.taskTurnSettled(turnEvent('run_1'));
    await subject.taskTurnSettled(turnEvent('run_1'));
    await subject.taskTurnSettled(
        turnEvent('run_2', {
            messageIds: [],
            outcome: 'failed',
            sequence: 0,
            starterUserId: 'bo',
            steererUserId: 'usr_ada',
        })
    );
    await subject.taskTurnSettled(turnEvent('run_3', { messageIds: ['m'], starterUserId: 'bo' }));
    await subject.taskTurnSettled(
        turnEvent('run_4', { messageIds: ['n'], outcome: 'failed', steererUserId: 'bo' })
    );
    expect(shown.map((item) => [item.title, item.options])).toEqual([
        ['Fix login', { body: 'task-finished', tag: 'cht_task' }],
        ['Fix login', { body: 'task-failed', tag: 'cht_task' }],
    ]);
    shown[0]?.onclick?.(new Event('click'));
    expect(opened).toEqual(['/task/tsk_login']);
});

test('a turn whose message already notified me stays quiet, in either order', async () => {
    const mention = (sequence: number) =>
        messageEvent(sequence, 'cht_task', { mentionedUserIds: ['usr_ada'] });
    const messageFirst = notifier();
    await messageFirst.messageCreated(mention(3));
    await messageFirst.taskTurnSettled(turnEvent('run_1'));
    expect(described).toEqual(['message_3']);
    const turnFirst = notifier();
    await turnFirst.taskTurnSettled(turnEvent('run_1'));
    await turnFirst.messageCreated(mention(4));
    expect(described).toEqual(['message_3', 'run_1']);
});

test('a Task I asked for in a Message notifies once, with the last text of its turn', async () => {
    const subject = notifier();
    const text = (sequence: number, progress: boolean) =>
        messageEvent(sequence, 'cht_task', { progress, taskOriginAuthorUserId: 'usr_ada' });
    await subject.messageCreated(text(3, true));
    await subject.messageCreated(text(4, true));
    expect(described).toEqual([]);
    await subject.messageCreated(text(4, false));
    await subject.messageCreated(text(4, false));
    expect(described).toEqual(['message_4']);
});

test('a last text I read in the open chat never notifies', async () => {
    const subject = notifier();
    subject.chatRead({ chatId: 'cht_task', sequence: 4 });
    await subject.messageCreated(
        messageEvent(4, 'cht_task', { taskOriginAuthorUserId: 'usr_ada' })
    );
    expect(described).toEqual([]);
});

test('a mention while a turn runs notifies at once, and its finish only when a later text ended it', async () => {
    const mention = (sequence: number) =>
        messageEvent(sequence, 'cht_task', { mentionedUserIds: ['usr_ada'], progress: true });
    const early = notifier();
    await early.messageCreated(mention(3));
    await early.taskTurnSettled(turnEvent('run_1'));
    expect(described).toEqual(['message_3', 'run_1']);
    const last = notifier();
    await last.messageCreated(mention(4));
    await last.messageCreated({
        ...mention(4),
        notifiedUserIds: ['usr_ada'],
        progress: false,
    });
    await last.taskTurnSettled(turnEvent('run_1'));
    expect(described).toEqual(['message_3', 'run_1', 'message_4']);
});

test('a failed turn notifies even when a message from it already did', async () => {
    const subject = notifier();
    await subject.messageCreated(messageEvent(3, 'cht_task', { mentionedUserIds: ['usr_ada'] }));
    await subject.taskTurnSettled(
        turnEvent('run_1', { outcome: 'failed', steererUserId: 'usr_ada' })
    );
    expect(described).toEqual(['message_3', 'run_1']);
});

test('a finished turn I have read stays quiet; a failed one still notifies', async () => {
    const subject = notifier();
    subject.chatRead({ chatId: 'cht_task', sequence: 4 });
    await subject.taskTurnSettled(turnEvent('run_1'));
    await subject.taskTurnSettled(
        turnEvent('run_2', { outcome: 'failed', steererUserId: 'usr_ada' })
    );
    expect(described).toEqual(['run_2']);
});

test('a turn that settles while Haus is in view never notifies later', async () => {
    const subject = notifier();
    desktop.background = false;
    await subject.taskTurnSettled(turnEvent('run_1'));
    desktop.background = true;
    await subject.taskTurnSettled(turnEvent('run_1'));
    expect(shown).toEqual([]);
});
