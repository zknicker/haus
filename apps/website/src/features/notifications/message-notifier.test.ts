import { beforeEach, expect, test } from 'bun:test';
import {
    described,
    desktop,
    dm,
    FakeNotification,
    messageEvent,
    notifier,
    opened,
    resetDesktop,
    shown,
} from './message-notifier.fixture.ts';
import { createMessageNotifier, type NotificationApi } from './message-notifier.ts';

beforeEach(resetDesktop);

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
    desktop.background = false;
    await subject.messageCreated(dm(1));
    desktop.background = true;
    desktop.enabled = false;
    await subject.messageCreated(dm(2));
    desktop.enabled = true;
    desktop.permission = 'denied';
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
