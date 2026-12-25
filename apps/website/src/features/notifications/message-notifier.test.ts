import { beforeEach, expect, test } from 'bun:test';
import type { MessageCreatedEvent, TaskTurnSettledEvent } from '@haus/api';
import { createMessageNotifier, type NotificationApi } from './message-notifier.ts';

interface Shown {
    close: () => void;
    onclick: ((event: Event) => void) | null;
    options: { body: string; tag: string };
    title: string;
}

let shown: Shown[] = [];
let permission: NotificationPermission = 'granted';
let background = true;
let enabled = true;
let described: string[] = [];
let opened: string[] = [];

class FakeNotification {
    static get permission() {
        return permission;
    }
    onclick: ((event: Event) => void) | null = null;
    options: { body: string; tag: string };
    title: string;
    constructor(title: string, options: { body: string; tag: string }) {
        this.title = title;
        this.options = options;
        shown.push(this);
    }
    close() {}
}

beforeEach(() => {
    shown = [];
    described = [];
    opened = [];
    permission = 'granted';
    background = true;
    enabled = true;
});

function messageEvent(
    sequence: number,
    chatId: string,
    facts: Partial<
        Pick<
            MessageCreatedEvent,
            'authorUserId' | 'conversationKind' | 'mentionedUserIds' | 'replyToAuthorUserId'
        >
    > = {}
) {
    return {
        authorUserId: facts.authorUserId ?? null,
        chatId,
        conversationKind: facts.conversationKind ?? 'channel',
        mentionedUserIds: facts.mentionedUserIds ?? [],
        messageId: `message_${sequence}`,
        replyToAuthorUserId: facts.replyToAuthorUserId ?? null,
        sequence,
        serverId: 'server_one',
        taskId: null,
        taskOriginAuthorUserId: null,
    } satisfies MessageCreatedEvent;
}

const dm = (sequence: number) => messageEvent(sequence, 'cht_dm', { conversationKind: 'dm' });

function turnEvent(runId: string, facts: Partial<TaskTurnSettledEvent> = {}) {
    return {
        chatId: 'cht_task',
        messageIds: ['message_4', 'message_3'],
        originMessageId: null,
        outcome: 'finished',
        runId,
        sequence: 4,
        serverId: 'server_one',
        starterUserId: 'usr_ada',
        steererUserId: null,
        taskId: 'tsk_login',
        ...facts,
    } satisfies TaskTurnSettledEvent;
}

function notifier() {
    return createMessageNotifier({
        describe: async (event, reason) => {
            described.push(event.messageId);
            return { body: `body ${event.messageId}`, path: `/open/${reason}`, title: 'Orbit' };
        },
        describeTaskTurn: async (event, reason) => {
            described.push(event.runId);
            return { body: reason, path: `/task/${event.taskId}`, title: 'Fix login' };
        },
        isBackground: () => background,
        isEnabled: () => enabled,
        isSubscribed: (chatId) => chatId === 'cht_captain_subscribed',
        notificationApi: FakeNotification as unknown as NotificationApi,
        onOpen: (path) => opened.push(path),
        viewerUserId: () => 'usr_ada',
    });
}

test('every DM message notifies, tagged by its Chat so newer ones replace older', async () => {
    const subject = notifier();
    await subject.messageCreated(dm(1));
    await subject.messageCreated(dm(2));
    expect(shown.map((item) => [item.title, item.options])).toEqual([
        ['Orbit', { body: 'body message_1', tag: 'cht_dm' }],
        ['Orbit', { body: 'body message_2', tag: 'cht_dm' }],
    ]);
    shown[0]?.onclick?.(new Event('click'));
    expect(opened).toEqual(['/open/dm']);
});

test('a Channel message notifies only for a mention or a reply to my message', async () => {
    const subject = notifier();
    for (const event of [
        messageEvent(1, 'cht_product'),
        messageEvent(2, 'cht_product', { mentionedUserIds: ['usr_bo'] }),
        messageEvent(3, 'cht_product', { mentionedUserIds: ['usr_ada'] }),
        messageEvent(4, 'cht_product', { replyToAuthorUserId: 'usr_ada' }),
    ]) {
        await subject.messageCreated(event);
    }
    expect(described).toEqual(['message_3', 'message_4']);
});

test('a Captain chat message notifies only while I am subscribed to that chat', async () => {
    const subject = notifier();
    await subject.messageCreated(
        messageEvent(1, 'cht_captain_subscribed', { conversationKind: 'captain' })
    );
    await subject.messageCreated(
        messageEvent(2, 'cht_captain_other', { conversationKind: 'captain' })
    );
    expect(described).toEqual(['message_1']);
    expect(opened).toEqual([]);
});

test('my own messages never notify', async () => {
    const subject = notifier();
    await subject.messageCreated(
        messageEvent(1, 'cht_dm', { authorUserId: 'usr_ada', conversationKind: 'dm' })
    );
    await subject.messageCreated(
        messageEvent(2, 'cht_product', {
            authorUserId: 'usr_ada',
            mentionedUserIds: ['usr_ada'],
        })
    );
    expect(shown).toEqual([]);
});

test('nothing is read or shown while Haus is in view, off, or not permitted', async () => {
    const subject = notifier();
    background = false;
    await subject.messageCreated(dm(1));
    background = true;
    enabled = false;
    await subject.messageCreated(dm(2));
    enabled = true;
    permission = 'denied';
    await subject.messageCreated(dm(3));
    expect(described).toEqual([]);
    expect(shown).toEqual([]);
});

test('a duplicated live event notifies once', async () => {
    const subject = notifier();
    await subject.messageCreated(dm(1));
    await subject.messageCreated(dm(1));
    expect(shown).toHaveLength(1);
});

test('a message its Chat has been read through never notifies', async () => {
    const subject = notifier();
    subject.chatRead({ chatId: 'cht_dm', sequence: 5 });
    await subject.messageCreated(dm(4));
    await subject.messageCreated(dm(5));
    subject.chatRead({ chatId: 'cht_other', sequence: 9 });
    subject.chatRead({ chatId: 'cht_dm', sequence: 3 });
    await subject.messageCreated(dm(7));
    expect(described).toEqual(['message_7']);
    expect(shown).toHaveLength(1);
});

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
    background = false;
    await subject.taskTurnSettled(turnEvent('run_1'));
    background = true;
    await subject.taskTurnSettled(turnEvent('run_1'));
    expect(shown).toEqual([]);
});

test('a read arriving while the message text is fetched cancels its notification', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
        release = resolve;
    });
    const subject = createMessageNotifier({
        describe: async () => {
            await gate;
            return { body: 'body', path: '/open', title: 'Orbit' };
        },
        describeTaskTurn: async () => null,
        isBackground: () => true,
        isEnabled: () => true,
        isSubscribed: () => false,
        notificationApi: FakeNotification as unknown as NotificationApi,
        onOpen: () => {},
        viewerUserId: () => 'usr_ada',
    });
    const pending = subject.messageCreated(dm(3));
    subject.chatRead({ chatId: 'cht_dm', sequence: 3 });
    release();
    await pending;
    expect(shown).toEqual([]);
});
