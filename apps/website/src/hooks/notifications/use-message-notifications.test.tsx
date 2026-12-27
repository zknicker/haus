import { beforeEach, expect, test } from 'bun:test';
import { testChat } from '../../features/chats/chat.fixture.ts';
import {
    FakeNotification,
    messageEvent,
    resetDesktop,
    shown,
} from '../../features/notifications/message-notifier.fixture.ts';
import type { NotificationApi } from '../../features/notifications/message-notifier.ts';
import { installKeptChatViewTestDom } from '../../test-support/kept-chat-views-harness.tsx';
import { message } from '../../test-support/transcript-render-harness.tsx';
import { mountCallHook } from '../../test-support/trpc-call-harness.tsx';
import { useMessageNotifications } from './use-message-notifications.ts';

installKeptChatViewTestDom();
beforeEach(resetDesktop);

const surface = {
    isBackground: () => true,
    isEnabled: () => true,
    notificationApi: FakeNotification as unknown as NotificationApi,
    onOpen: () => undefined,
};

async function alertsFor(participantUserIds: string[], taskId: string | null = null) {
    const { harness, hook, mounted } = await mountCallHook(
        () => useMessageNotifications({ id: 'server_one', slug: 'haus' }, surface),
        ({ path }) =>
            ({
                'agent.list': [],
                'chat.get': testChat({ id: 'cht_q4', participantUserIds }),
                'chat.list': [],
                'chat.messages': {
                    messages: [{ ...message('cht_q4', 1, 'agt_blippy'), id: 'message_1' }],
                    nextAfterSequence: null,
                    nextBeforeSequence: null,
                    scannedThroughSequence: 1,
                    tasks: [],
                },
                'member.list': { members: [], viewerRole: 'member', viewerUserId: 'usr_ada' },
            })[path] ?? null
    );
    await harness.act(async () => {
        hook().onMessageCreated({
            ...messageEvent(1, 'cht_q4', { replyToAuthorUserId: 'usr_ada' }),
            taskId,
        });
        await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await mounted.unmount();
    return shown.length;
}

test('a reply in a joined channel alerts', async () => {
    expect(await alertsFor(['usr_ada'])).toBe(1);
});

test('a reply in a channel the person has not joined stays quiet', async () => {
    expect(await alertsFor(['usr_bo'])).toBe(0);
});

test('a Task reply alerts whoever it answers, with no channel to join', async () => {
    expect(await alertsFor([], 'tsk_login')).toBe(1);
});
