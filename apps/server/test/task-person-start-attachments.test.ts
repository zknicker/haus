import { afterAll, beforeAll, expect, test } from 'bun:test';
import { makeTestRuntime } from '@haus/effect';
import { openAttachmentRoot } from '../src/attachments/attachment-root.ts';
import { deleteUnusedUploads } from '../src/attachments/unused-upload-retention.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { agentCreationFixture } from './agent-creation.fixture.ts';
import type { HausClient } from './haus-client.ts';

const fixture = agentCreationFixture();
const runtime = makeTestRuntime();
const day = 24 * 60 * 60 * 1000;
let connection: HausConnection;
let bea: HausClient;

beforeAll(async () => {
    connection = await connectHausDatabase(fixture.harness.databaseUrl);
    bea = await fixture.signIn('user_task_files_bea', ['bea-files@haus.test']);
    const { token } = await fixture.owner.trpc.invitation.create.mutate({
        email: 'bea-files@haus.test',
        serverId: fixture.serverId,
    });
    await bea.trpc.invitation.accept.mutate({ token });
});

afterAll(async () => {
    bea?.close();
    await connection?.close();
    await runtime.dispose();
});

test('a Task’s first message carries the files uploaded for it, in order, and they join its chat', async () => {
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
    expect(
        await fixture.harness.sql`
            select distinct chat_id from attachments where id in (${log.id}, ${shot.id})
        `
    ).toEqual([{ chat_id: task.chatId }]);
});

test('only the uploader reads a file before its Task starts, and every member reads it after', async () => {
    const shot = await upload('private.png', 'image/png');
    expect((await download(fixture.owner, shot.id)).status).toBe(200);
    expect((await download(bea, shot.id)).status).toBe(403);
    expect((await download(fixture.outsider, shot.id)).status).toBe(403);
    const runner = await fixture.mintRunner('run_task_files_reader');
    const asCaptain = await fetch(
        new URL(`/api/agent/attachments/${shot.id}`, fixture.harness.url),
        { headers: { authorization: `Bearer ${runner.token}` } }
    );
    expect(await asCaptain.json()).toMatchObject({ code: 'ATTACHMENT_NOT_VISIBLE' });

    await start('req-start-private', { attachmentIds: [shot.id], prompt: 'Now shared' });
    expect((await download(bea, shot.id)).status).toBe(200);
    expect((await download(fixture.outsider, shot.id)).status).toBe(403);
});

test('a person outside the Server cannot upload a file for a Task', async () => {
    await expect(
        fixture.outsider.trpc.attachment.reserve.mutate({
            chatId: null,
            filename: 'intruder.png',
            mediaType: 'image/png',
            nonce: 'upload-intruder',
            serverId: fixture.serverId,
        })
    ).rejects.toMatchObject({ data: { code: 'FORBIDDEN' } });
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

test('a file another Task holds, or someone else uploaded, starts nothing', async () => {
    const used = await upload('used.png', 'image/png');
    await start('req-start-first', { attachmentIds: [used.id], prompt: 'First' });
    const theirs = await upload('theirs.png', 'image/png', bea);
    const tasks = () =>
        fixture.harness
            .sql`select count(*)::int as count from tasks where server_id = ${fixture.serverId}`;
    const before = await tasks();
    for (const [requestId, id] of [
        ['req-start-used', used.id],
        ['req-start-theirs', theirs.id],
    ]) {
        await expect(start(requestId, { attachmentIds: [id], prompt: 'Again' })).rejects.toThrow(
            'Every attachment must be ready'
        );
    }
    expect(await tasks()).toEqual(before);
    expect((await download(fixture.owner, theirs.id)).status).toBe(403);
});

test('a file no Task ever took is deleted after a week, and a used one stays', async () => {
    const unused = await upload('unused.png', 'image/png');
    const used = await upload('kept.png', 'image/png');
    await start('req-start-kept', { attachmentIds: [used.id], prompt: 'Keep this' });
    const root = await openAttachmentRoot(fixture.harness.attachmentRoot, runtime);

    await deleteUnusedUploads(connection.db, root, new Date(Date.now() + 6 * day));
    expect((await download(fixture.owner, unused.id)).status).toBe(200);

    await deleteUnusedUploads(connection.db, root, new Date(Date.now() + 8 * day));
    expect((await download(fixture.owner, unused.id)).status).toBe(404);
    await expect(root.openObject(fixture.serverId, unused.id)).rejects.toMatchObject({
        code: 'ENOENT',
    });
    expect((await download(fixture.owner, used.id)).status).toBe(200);
});

async function start(requestId: string, ask: { attachmentIds: string[]; prompt: string }) {
    return await fixture.owner.trpc.task.start.mutate({
        computerId: fixture.computerId,
        model: 'gpt-5.6-sol',
        projectId: fixture.projectId,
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

async function download(client: HausClient, attachmentId: string) {
    return await fetch(
        new URL(`/attachments/${fixture.serverId}/${attachmentId}`, fixture.harness.url),
        {
            headers: {
                authorization: `Bearer ${client.sessionToken}`,
                origin: fixture.harness.appOrigin,
            },
        }
    );
}

async function upload(filename: string, mediaType: string, client = fixture.owner) {
    const reservation = await client.trpc.attachment.reserve.mutate({
        chatId: null,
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
                authorization: `Bearer ${client.sessionToken}`,
                'content-type': 'application/octet-stream',
                origin: fixture.harness.appOrigin,
            },
            method: 'PUT',
        }
    );
    expect(response.status).toBe(200);
    return (await response.json()).attachment as { id: string };
}
