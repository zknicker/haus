import { afterAll, beforeAll, expect, test } from 'bun:test';
import { createTestChannel, joinTestChannel } from './channel.fixture.ts';
import type { HausClient } from './haus-client.ts';
import { seedOpenDecision } from './haus-decisions.fixture.ts';
import { type NotificationFixture, startNotificationFixture } from './notification.fixture.ts';

let fixture: NotificationFixture;

beforeAll(async () => {
    fixture = await startNotificationFixture();
});

afterAll(async () => {
    await fixture.close();
});

test('someone who has not joined a channel reads it, and joins before writing there', async () => {
    const { orbitAgentId, owner, peer, peerUserId, serverId } = fixture;
    const channel = await open('window', [orbitAgentId]);
    const { message } = await say(owner, channel.id, 'The glazier comes on Tuesday.');
    const { claim } = await owner.trpc.claim.create.mutate({
        chatId: channel.id,
        content: 'Call the glazier',
        nonce: crypto.randomUUID(),
        serverId,
    });
    const messageId = message.id;
    const writes = {
        assign: () =>
            peer.trpc.claim.assign.mutate({
                assignee: { agentId: orbitAgentId },
                expectedVersion: claim.version,
                messageId: claim.messageId,
                serverId,
            }),
        claim: () =>
            peer.trpc.claim.create.mutate({
                chatId: channel.id,
                content: 'Measure the frame',
                nonce: crypto.randomUUID(),
                serverId,
            }),
        close: () =>
            peer.trpc.claim.update.mutate({
                expectedVersion: claim.version,
                messageId: claim.messageId,
                patch: { status: 'closed' },
                serverId,
            }),
        promote: () => peer.trpc.claim.promote.mutate({ messageId, serverId }),
        react: () =>
            peer.trpc.chat.react.mutate({ emoji: '👍', messageId, remove: false, serverId }),
        send: () => say(peer, channel.id, 'I can be there.'),
        type: () =>
            peer.trpc.chat.publishComposition.mutate({
                chatId: channel.id,
                compositionId: 'window-draft',
                serverId,
                text: 'I can',
            }),
        upload: () =>
            peer.trpc.attachment.reserve.mutate({
                chatId: channel.id,
                filename: 'frame.png',
                mediaType: 'image/png',
                nonce: 'window-upload',
                serverId,
            }),
    };

    for (const write of Object.values(writes)) {
        await expect(write()).rejects.toMatchObject({
            data: { chatLane: { code: 'POST_OUTSIDE_CHANNEL' }, code: 'FORBIDDEN' },
            message: 'You’re not in #window. Choose “Join channel” to write here.',
        });
    }

    const chat = { chatId: channel.id, serverId };
    expect(await peer.trpc.chat.get.query(chat)).toMatchObject({ unreadCount: 0 });
    expect((await peer.trpc.chat.messages.query({ ...chat, limit: 10 })).messages).toHaveLength(2);

    await peer.trpc.chat.addChannelMembers.mutate({ ...chat, userIds: [peerUserId] });
    expect(await writes.send()).toMatchObject({ message: { content: 'I can be there.' } });
});

test('bytes for an attachment reserved before leaving are refused', async () => {
    const { harness, peer, peerUserId, serverId } = fixture;
    const channel = await open('frames');
    const chat = { chatId: channel.id, serverId };
    await peer.trpc.chat.addChannelMembers.mutate({ ...chat, userIds: [peerUserId] });
    const { attachmentId } = await peer.trpc.attachment.reserve.mutate({
        ...chat,
        filename: 'frame.png',
        mediaType: 'image/png',
        nonce: 'frames-upload',
    });
    await peer.trpc.chat.removeChannelMember.mutate({ ...chat, userId: peerUserId });

    const response = await fetch(new URL(`/attachments/${serverId}/${attachmentId}`, harness.url), {
        body: new Uint8Array([1, 2, 3]),
        headers: {
            authorization: `Bearer ${peer.sessionToken}`,
            'content-type': 'application/octet-stream',
            origin: harness.appOrigin,
        },
        method: 'PUT',
    });

    expect({ body: await response.json(), status: response.status }).toEqual({
        body: { error: 'You’re not in #frames. Choose “Join channel” to write here.' },
        status: 403,
    });
});

test('someone outside an archived channel cannot bring it back by writing there', async () => {
    const { owner, peer, serverId } = fixture;
    const channel = await open('put-away');
    const chat = { chatId: channel.id, serverId };
    await owner.trpc.chat.archiveChannel.mutate(chat);

    await expect(say(peer, channel.id, 'One more thing.')).rejects.toMatchObject({
        data: { chatLane: { code: 'POST_OUTSIDE_CHANNEL' } },
    });

    expect((await owner.trpc.chat.get.query(chat)).archivedAt).toBeString();
});

test('someone who left a channel still answers the Decision that asks them there', async () => {
    const { harness, orbitAgentId, peer, peerUserId, serverId } = fixture;
    const channel = await open('prices', [orbitAgentId]);
    await joinTestChannel(harness.sql, { chatId: channel.id, serverId, userIds: [peerUserId] });
    const decision = await seedOpenDecision(
        harness,
        { ownerUserId: peerUserId, serverId },
        { askerId: orbitAgentId, chatId: channel.id }
    );
    const chat = { chatId: channel.id, serverId };
    await peer.trpc.chat.removeChannelMember.mutate({ ...chat, userId: peerUserId });

    const { message } = await peer.trpc.decision.answer.mutate({
        answer: { kind: 'text', text: 'Hold until Friday' },
        decisionId: decision.id,
        nonce: crypto.randomUUID(),
        serverId,
    });

    expect(message).toMatchObject({ chatId: channel.id, content: 'Hold until Friday' });
    expect(
        await harness.sql`
            select state from agent_inbox
            where agent_id = ${orbitAgentId} and dedupe_key = ${message.id}
        `
    ).toEqual([{ state: 'queued' }]);
    expect((await peer.trpc.chat.get.query(chat)).participantUserIds).not.toContain(peerUserId);
    await expect(say(peer, channel.id, 'And one more thing.')).rejects.toMatchObject({
        data: { chatLane: { code: 'POST_OUTSIDE_CHANNEL' } },
    });
});

async function open(name: string, agentIds: string[] = []) {
    return await createTestChannel(fixture.owner, { agentIds, name, serverId: fixture.serverId });
}

async function say(client: HausClient, chatId: string, content: string) {
    return await client.trpc.chat.send.mutate({
        chatId,
        content,
        nonce: crypto.randomUUID(),
        serverId: fixture.serverId,
    });
}
