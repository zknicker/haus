import { expect, test } from 'bun:test';
import { agentCreationFixture } from './agent-creation.fixture.ts';

const fixture = agentCreationFixture();

test('a Task’s first message carries the files uploaded to its Project, in order', async () => {
    const shot = await upload('mock.png', 'image/png');
    const log = await upload('export.log', 'text/plain');
    const { task } = await start('req-start-files', {
        attachmentIds: [log.id, shot.id],
        prompt: 'Match this mock',
    });
    expect(task.title).toBe('Match this mock');
    expect(await firstMessage(task.chatId ?? '')).toMatchObject({
        attachments: [log, shot],
        content: 'Match this mock',
    });
    const project = await fixture.owner.trpc.chat.messages.query({
        chatId: fixture.channelId,
        serverId: fixture.serverId,
    });
    expect(project.messages.flatMap((message) => message.attachments)).toEqual([]);
});

test('an image alone starts a Task named after it, and a repeated start answers the same Task', async () => {
    const shot = await upload('checkout-bug.png', 'image/png');
    const request = { attachmentIds: [shot.id], prompt: '' };
    const { task } = await start('req-start-image', request);
    expect(task.title).toBe('checkout-bug.png');
    expect(await firstMessage(task.chatId ?? '')).toMatchObject({
        attachments: [shot],
        content: '',
    });
    expect((await start('req-start-image', request)).task.id).toBe(task.id);
});

test('an attachment another message holds starts nothing', async () => {
    const shot = await upload('used.png', 'image/png');
    await fixture.owner.trpc.chat.send.mutate({
        attachmentIds: [shot.id],
        chatId: fixture.channelId,
        content: '',
        nonce: 'used-attachment',
        serverId: fixture.serverId,
    });
    await expect(
        start('req-start-used', { attachmentIds: [shot.id], prompt: 'Again' })
    ).rejects.toThrow('Every attachment must be ready');
});

async function start(requestId: string, ask: { attachmentIds: string[]; prompt: string }) {
    return await fixture.owner.trpc.task.start.mutate({
        computerId: fixture.computerId,
        model: 'gpt-5.6-sol',
        projectId: fixture.channelId,
        requestId,
        serverId: fixture.serverId,
        ...ask,
    });
}

async function firstMessage(chatId: string) {
    const page = await fixture.owner.trpc.chat.messages.query({
        chatId,
        serverId: fixture.serverId,
    });
    return page.messages[0];
}

async function upload(filename: string, mediaType: string) {
    const reservation = await fixture.owner.trpc.attachment.reserve.mutate({
        chatId: fixture.channelId,
        filename,
        mediaType,
        nonce: `upload-${filename}`,
        serverId: fixture.serverId,
    });
    const response = await fetch(
        new URL(
            `/attachments/${fixture.serverId}/${reservation.attachmentId}`,
            fixture.harness.url
        ),
        {
            body: new TextEncoder().encode(filename),
            headers: {
                authorization: `Bearer ${fixture.owner.sessionToken}`,
                'content-type': 'application/octet-stream',
                origin: fixture.harness.appOrigin,
            },
            method: 'PUT',
        }
    );
    expect(response.status).toBe(200);
    return (await response.json()).attachment as { id: string };
}
