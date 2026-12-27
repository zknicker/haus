import { afterAll, beforeAll, expect, test } from 'bun:test';
import { countUnreadInboxRows } from '../src/chats/unread-chat-count.ts';
import { type NotificationFixture, startNotificationFixture } from './notification.fixture.ts';
import { startTestTask } from './task-place.fixture.ts';

let fixture: NotificationFixture;

beforeAll(async () => {
    fixture = await startNotificationFixture();
});

afterAll(async () => {
    await fixture.close();
});

test('the badge count equals unread chat.list rows plus unread Tasks, across Servers', async () => {
    const { createChannel, harness, owner, ownerUserId, peer, serverId } = fixture;
    const servers = [serverId];
    let count = await expectCountMatchesList(servers);

    const dmId = (await peer.trpc.chat.ensureDm.mutate({ peerUserId: ownerUserId, serverId })).id;
    await peer.trpc.chat.send.mutate({ chatId: dmId, content: 'Ping', nonce: 'cnt-dm', serverId });
    count = await expectStep(servers, count, 1);

    const channelId = await createChannel('count-unread');
    await peer.trpc.chat.send.mutate({
        chatId: channelId,
        content: 'Top-level news.',
        nonce: 'cnt-channel',
        serverId,
    });
    count = await expectStep(servers, count, 1);

    const mentionChannelId = await createChannel('count-mention');
    const mentionTask = await startTestTask(harness, owner, {
        channelId: mentionChannelId,
        serverId,
        title: 'Mention check',
    });
    await markAllRead(mentionChannelId);
    count = await expectStep(servers, count, 0);
    await peer.trpc.chat.send.mutate({
        chatId: mentionTask.chatId,
        content: `[@Ada](user://${ownerUserId}) a look?`,
        nonce: 'cnt-mention-task',
        serverId,
    });
    expect(await unreadOf(mentionChannelId)).toBe(0);
    count = await expectStep(servers, count, 1);

    const followChannelId = await createChannel('count-follow');
    const followTask = await startTestTask(harness, owner, {
        channelId: followChannelId,
        serverId,
        title: 'Follow check',
    });
    await markAllRead(followChannelId);
    const quiet = await peer.trpc.chat.send.mutate({
        chatId: followTask.chatId,
        content: 'Quiet update.',
        nonce: 'cnt-follow-task',
        serverId,
    });
    count = await expectStep(servers, count, 0);
    await owner.trpc.task.setFollow.mutate({ followed: true, serverId, taskId: followTask.id });
    count = await expectStep(servers, count, 1);

    const task = { serverId, taskId: followTask.id };
    await owner.trpc.task.archive.mutate({ ...task, expectedVersion: 1 });
    count = await expectStep(servers, count, -1);
    expect((await owner.trpc.task.get.query(task)).unreadCount).toBe(0);
    await owner.trpc.task.unarchive.mutate({ ...task, expectedVersion: 2 });
    count = await expectStep(servers, count, 1);

    await owner.trpc.chat.markRead.mutate({
        chatId: followTask.chatId,
        sequence: quiet.message.sequence,
        serverId,
    });
    count = await expectStep(servers, count, -1);

    await markAllRead(dmId);
    count = await expectStep(servers, count, -1);

    await owner.trpc.chat.archiveChannel.mutate({ chatId: channelId, serverId });
    count = await expectStep(servers, count, -1);

    await owner.trpc.task.archive.mutate({
        expectedVersion: 1,
        serverId,
        taskId: mentionTask.id,
    });
    count = await expectStep(servers, count, -1);

    const sideSlug = 'count-side';
    const sideServerId = (
        await peer.trpc.server.create.mutate({ displayName: 'Count Side', slug: sideSlug })
    ).id;
    const { token } = await peer.trpc.invitation.create.mutate({
        email: 'ada@haus.test',
        serverId: sideServerId,
    });
    await owner.trpc.invitation.accept.mutate({ token });
    const sideDmId = (
        await peer.trpc.chat.ensureDm.mutate({ peerUserId: ownerUserId, serverId: sideServerId })
    ).id;
    await peer.trpc.chat.send.mutate({
        chatId: sideDmId,
        content: 'Over here.',
        nonce: 'cnt-side-dm',
        serverId: sideServerId,
    });
    count = await expectStep([serverId, sideServerId], count, 1);

    await peer.trpc.member.remove.mutate({
        confirmation: sideSlug,
        serverId: sideServerId,
        userId: ownerUserId,
    });
    await expectStep(servers, count, -1);
});

async function expectStep(serverIds: readonly string[], before: number, delta: number) {
    const after = await expectCountMatchesList(serverIds);
    expect(after - before).toBe(delta);
    return after;
}

async function expectCountMatchesList(serverIds: readonly string[]) {
    let listed = 0;
    for (const serverId of serverIds) {
        const chats = await fixture.owner.trpc.chat.list.query({ serverId });
        listed += chats.filter((chat) => chat.unreadCount > 0).length;
        const { previews } = await fixture.owner.trpc.chat.unreadPreviews.query({ serverId });
        listed += previews.filter((preview) => preview.task !== null).length;
    }
    const { count } = await fixture.owner.trpc.chat.unreadChatCount.query();
    expect(count).toBe(listed);
    expect(await countUnreadInboxRows(fixture.database.db, fixture.ownerUserId)).toBe(listed);
    return count;
}

async function unreadOf(chatId: string) {
    const chats = await fixture.owner.trpc.chat.list.query({ serverId: fixture.serverId });
    return chats.find((chat) => chat.id === chatId)?.unreadCount;
}

async function markAllRead(chatId: string) {
    const chats = await fixture.owner.trpc.chat.list.query({ serverId: fixture.serverId });
    const chat = chats.find((candidate) => candidate.id === chatId);
    await fixture.owner.trpc.chat.markRead.mutate({
        chatId,
        sequence: chat?.lastMessageSequence ?? 0,
        serverId: fixture.serverId,
    });
}
