import { afterAll, beforeAll, expect, test } from 'bun:test';
import { lstat } from 'node:fs/promises';
import { join } from 'node:path';
import { makeTestRuntime } from '@haus/effect';
import { openAttachmentRoot } from '../src/attachments/attachment-root.ts';
import { createHomedAgent } from './agent-home.fixture.ts';
import { createTestChannel } from './channel.fixture.ts';
import { createHausClient, type HausClient } from './haus-client.ts';
import { type HausServerHarness, startHausServerHarness } from './haus-server-harness.ts';
import { captureAllTopics, publishedSince } from './realtime-capture.ts';

let harness: HausServerHarness;
let owner: HausClient;
let member: HausClient;
let serverId: string;
let sageId: string;
const runtime = makeTestRuntime();

beforeAll(async () => {
    harness = await startHausServerHarness();
    owner = await signIn('channel-lifecycle-owner');
    member = await signIn('channel-lifecycle-member');
    const server = await owner.trpc.server.create.mutate({
        displayName: 'Lifecycle HQ',
        slug: 'lifecycle-hq',
    });
    serverId = server.id;

    await member.trpc.server.create.mutate({
        displayName: 'Member Root',
        slug: 'channel-lifecycle-member-root',
    });
    const ownerUserId = await userId('channel-lifecycle-owner');
    const memberUserId = await userId('channel-lifecycle-member');
    await harness.sql`
        insert into server_memberships (id, server_id, user_id, role)
        values ('mem_lifecycle_member', ${serverId}, ${memberUserId}, 'member')
    `;
    await harness.sql`
        insert into computers (
            id, server_id, attached_by_user_id, credential_hash, reported_inventory, health
        ) values (
            'cmp_lifecycle0000000', ${serverId}, ${ownerUserId}, ${'f'.repeat(64)},
            ${{
                runtimes: [
                    {
                        id: 'codex',
                        label: 'Codex',
                        models: [{ id: 'gpt-5.6-sol', label: 'GPT-5.6 Sol' }],
                    },
                ],
            }}::jsonb,
            'healthy'
        )
    `;
    sageId = (
        await createHomedAgent(owner, {
            computerId: 'cmp_lifecycle0000000',
            displayName: 'Sage',
            handle: 'sage',
            modelId: 'gpt-5.6-sol',
            runtimeId: 'codex',
            serverId,
        })
    ).agent.id;
});

afterAll(async () => {
    await runtime.dispose();
    owner?.close();
    member?.close();
    await harness?.close();
});

test('archiving hides a channel from the list and keeps its queued work and history', async () => {
    const channel = await createTestChannel(owner, {
        agentIds: [sageId],
        name: 'archive-me',
        serverId,
    });
    await send(channel.id, 'durable archive fixture');
    expect(await pendingWorkCount(channel.id)).toBe(1);

    const receipt = await member.trpc.chat.archiveChannel.mutate({ chatId: channel.id, serverId });

    expect(receipt.archivedAt).toBeString();
    expect(await pendingWorkCount(channel.id)).toBe(1);
    expect(await listedIds(owner)).not.toContain(channel.id);
    await expect(owner.trpc.chat.listArchived.query({ serverId })).resolves.toMatchObject([
        { archivedAt: receipt.archivedAt, id: channel.id },
    ]);
    await expect(
        owner.trpc.chat.get.query({ chatId: channel.id, serverId })
    ).resolves.toMatchObject({ archivedAt: receipt.archivedAt, id: channel.id });
    await expect(
        owner.trpc.chat.search.query({ query: 'durable archive fixture', serverId })
    ).resolves.toMatchObject([{ chatArchivedAt: receipt.archivedAt, chatId: channel.id }]);
});

test('the next message, a claim included, unarchives the channel and announces it', async () => {
    const channel = await createTestChannel(owner, { name: 'reopens', serverId });
    for (const post of [
        () => send(channel.id, 'Back to it.'),
        () =>
            owner.trpc.claim.create.mutate({
                chatId: channel.id,
                content: 'Pick this up',
                nonce: crypto.randomUUID(),
                serverId,
            }),
    ]) {
        await owner.trpc.chat.archiveChannel.mutate({ chatId: channel.id, serverId });
        const realtime = captureAllTopics();
        await post();
        const events = await publishedSince(realtime, serverId);
        realtime.stop();

        expect(events).toContainEqual(
            expect.objectContaining({
                action: 'unarchived',
                chatId: channel.id,
                type: 'chat.lifecycle',
            })
        );
        expect(await listedIds(owner)).toContain(channel.id);
    }
});

test('a refused message leaves the channel archived', async () => {
    const channel = await createTestChannel(owner, { name: 'stays-archived', serverId });
    await owner.trpc.chat.archiveChannel.mutate({ chatId: channel.id, serverId });

    await expect(send(channel.id, '@sage are you there?')).rejects.toMatchObject({
        data: { chatLane: { code: 'MENTION_OUTSIDE_CHANNEL' } },
    });
    expect(await listedIds(owner)).not.toContain(channel.id);
});

test('a name that exists, ignoring case and archived ones, returns that channel unchanged', async () => {
    const channel = await createTestChannel(owner, { name: 'retries', serverId });
    await owner.trpc.chat.archiveChannel.mutate({ chatId: channel.id, serverId });
    const realtime = captureAllTopics();

    const again = await member.trpc.chat.createChannel.mutate({
        agentIds: [sageId],
        name: 'Retries',
        serverId,
    });

    expect(again).toMatchObject({
        chat: { id: channel.id, name: 'retries', participantAgentIds: [] },
        created: false,
    });
    expect(again.chat.archivedAt).toBeString();
    expect(await publishedSince(realtime, serverId)).toEqual([]);
    realtime.stop();
});

test('deletes the channel aggregate and announces its deletion', async () => {
    const realtime = captureAllTopics();
    const channel = await createTestChannel(owner, { name: 'delete-me', serverId });
    const reservation = await owner.trpc.attachment.reserve.mutate({
        chatId: channel.id,
        filename: 'delete-me.txt',
        mediaType: 'text/plain',
        nonce: 'delete-attachment-reservation',
        serverId,
    });
    const upload = await fetch(
        new URL(`/attachments/${serverId}/${reservation.attachmentId}`, harness.url),
        {
            body: 'delete these bytes',
            headers: {
                authorization: `Bearer ${owner.sessionToken}`,
                'content-type': 'application/octet-stream',
            },
            method: 'PUT',
        }
    );
    expect(upload.status).toBe(200);
    const root = await openAttachmentRoot(harness.attachmentRoot, runtime);
    const objectPath = join(root.path, root.objectKey(serverId, reservation.attachmentId));
    await expect(lstat(objectPath)).resolves.toBeDefined();
    const sent = await owner.trpc.chat.send.mutate({
        attachmentIds: [reservation.attachmentId],
        chatId: channel.id,
        content: 'erase this aggregate',
        nonce: 'delete-parent-message',
        serverId,
    });
    await owner.trpc.chat.send.mutate({
        chatId: channel.id,
        content: 'erase this inline reply',
        nonce: 'delete-reply-message',
        serverId,
        replyToMessageId: sent.message.id,
    });
    await expect(
        owner.trpc.chat.deleteChannel.mutate({
            chatId: channel.id,
            confirmation: 'wrong',
            serverId,
        })
    ).rejects.toThrow(/exactly/u);

    await owner.trpc.chat.deleteChannel.mutate({
        chatId: channel.id,
        confirmation: 'delete-me',
        serverId,
    });
    await expect(owner.trpc.chat.get.query({ chatId: channel.id, serverId })).rejects.toThrow();
    await expect(lstat(objectPath)).rejects.toMatchObject({ code: 'ENOENT' });
    await expect(
        owner.trpc.chat.search.query({ query: 'erase this aggregate', serverId })
    ).resolves.toEqual([]);
    const remaining = (await harness.sql`
        select
            (select count(*)::int from chats where id = ${channel.id}) as chats,
            (select count(*)::int from chat_messages
                where chat_id = ${channel.id}) as messages
    `) as Array<{ chats: number; messages: number }>;
    expect(remaining).toEqual([{ chats: 0, messages: 0 }]);
    const events = await publishedSince(realtime, serverId);
    realtime.stop();
    expect(events).toContainEqual(
        expect.objectContaining({ action: 'deleted', chatId: channel.id, type: 'chat.lifecycle' })
    );
});

async function listedIds(client: HausClient) {
    return (await client.trpc.chat.list.query({ serverId })).map(({ id }) => id);
}

async function pendingWorkCount(chatId: string) {
    const [row] = (await harness.sql`
        select count(*)::int as count from agent_inbox
        where server_id = ${serverId} and chat_id = ${chatId} and run_id is null
    `) as Array<{ count: number }>;
    return row.count;
}

async function send(chatId: string, content: string) {
    return await owner.trpc.chat.send.mutate({
        chatId,
        content,
        nonce: crypto.randomUUID(),
        serverId,
    });
}

async function signIn(subject: string) {
    return createHausClient(harness, await harness.humans.mintSessionToken(subject));
}

async function userId(subject: string) {
    const [row] = (await harness.sql`
        select id from users where auth_subject = ${subject}
    `) as Array<{ id: string }>;
    return row.id;
}
