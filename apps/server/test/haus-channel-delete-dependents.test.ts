import { afterAll, beforeAll, expect, test } from 'bun:test';
import { makeTestRuntime } from '@haus/effect';
import { openAttachmentRoot } from '../src/attachments/attachment-root.ts';
import { purgeDeletedChannels } from '../src/channels/delete-channel.ts';
import { connectHausDatabase } from '../src/postgres/connection.ts';
import { testSqlAgentHome } from './agent-home.ts';
import { createTestChannel } from './channel.fixture.ts';
import { createHausClient, type HausClient } from './haus-client.ts';
import { type HausServerHarness, startHausServerHarness } from './haus-server-harness.ts';
import { startTestTask } from './task-place.fixture.ts';

let harness: HausServerHarness;
let owner: HausClient;
let serverId: string;
const agentId = 'agt_delete_dependents';
const runtime = makeTestRuntime();

beforeAll(async () => {
    harness = await startHausServerHarness();
    owner = createHausClient(harness, await harness.humans.mintSessionToken('delete-dependents'));
    const server = await owner.trpc.server.create.mutate({
        displayName: 'Delete Dependents',
        slug: 'delete-dependents',
    });
    serverId = server.id;
    await harness.sql`INSERT INTO agents (id, server_id, handle, display_name, home_timezone, home_project_id)
        VALUES (${agentId}, ${serverId}, 'dependents-agent', 'Dependents Agent', 'UTC', ${await testSqlAgentHome(harness.sql, serverId)})`;
});

afterAll(async () => {
    owner?.close();
    await harness?.close();
    await runtime.dispose();
});

test('deletes Triggers anchored in the channel aggregate with the channel', async () => {
    const channel = await createTestChannel(owner, { name: 'automations', serverId });
    await insertTrigger('trg_dependents_armed', channel.id, null);
    await insertTrigger('trg_dependents_tombstone', channel.id, new Date());
    await harness.sql`INSERT INTO trigger_fires
        (id, server_id, trigger_id, payload, payload_bytes, received_at)
        VALUES ('trf_dependents', ${serverId}, 'trg_dependents_armed', '', 0, now())`;

    await expect(
        owner.trpc.chat.deleteChannel.mutate({
            chatId: channel.id,
            confirmation: 'automations',
            serverId,
        })
    ).resolves.toEqual({ chatId: channel.id, serverId });

    const remaining = (await harness.sql`
        select
            (select count(*)::int from chats where id = ${channel.id}) as chats,
            (select count(*)::int from triggers where anchor_chat_id = ${channel.id}) as triggers,
            (select count(*)::int from trigger_fires where id = 'trf_dependents') as fires
    `) as Array<{ chats: number; fires: number; triggers: number }>;
    expect(remaining).toEqual([{ chats: 0, fires: 0, triggers: 0 }]);
});

test('deletes a reminder anchored to a message there, and leaves the Task started from it', async () => {
    const channel = await createTestChannel(owner, { name: 'origin-goes', serverId });
    const request = await owner.trpc.chat.send.mutate({
        chatId: channel.id,
        content: 'Please chase the vendor',
        nonce: 'origin-goes-request',
        serverId,
    });
    const task = await startTestTask(harness, owner, {
        channelId: channel.id,
        originMessageId: request.message.id,
        serverId,
        title: 'Chase the vendor',
    });
    await harness.sql`INSERT INTO reminders
        (id, server_id, owner_agent_id, anchor_chat_id, anchor_message_id, title,
         fire_at, timezone, status, created_at, updated_at)
        VALUES ('rem_origin_goes', ${serverId}, ${agentId}, ${task.chatId}, ${request.message.id},
            'Chase again', now() + interval '1 hour', 'UTC', 'scheduled', now(), now())`;

    await expect(
        owner.trpc.chat.deleteChannel.mutate({
            chatId: channel.id,
            confirmation: 'origin-goes',
            serverId,
        })
    ).resolves.toEqual({ chatId: channel.id, serverId });

    expect(
        await harness.sql`
            select
                (select count(*)::int from chats where id = ${channel.id}) as channel,
                (select count(*)::int from chats where id = ${task.chatId}) as task,
                (select count(*)::int from reminders where id = 'rem_origin_goes') as reminders
        `
    ).toEqual([{ channel: 0, reminders: 0, task: 1 }]);
});

test('a purge that fails leaves no reminder or Trigger armed in the deleted channel', async () => {
    const { sql } = harness;
    const channel = await createTestChannel(owner, { name: 'purge-fails', serverId });
    const { message } = await owner.trpc.chat.send.mutate({
        chatId: channel.id,
        content: 'Watch the build',
        nonce: 'purge-fails-request',
        serverId,
    });
    await insertTrigger('trg_purge_fails', channel.id, null);
    await sql`INSERT INTO reminders
        (id, server_id, owner_agent_id, anchor_chat_id, anchor_message_id, title,
         fire_at, timezone, status, created_at, updated_at)
        VALUES ('rem_purge_fails', ${serverId}, ${agentId}, ${channel.id}, ${message.id},
            'Check the build', now() + interval '1 hour', 'UTC', 'scheduled', now(), now())`;
    await sql`CREATE FUNCTION refuse_channel_purge() RETURNS trigger LANGUAGE plpgsql
        AS $$ BEGIN RAISE EXCEPTION 'purge refused'; END $$`;
    await sql`CREATE TRIGGER refuse_channel_purge BEFORE DELETE ON chats
        FOR EACH ROW EXECUTE FUNCTION refuse_channel_purge()`;

    await owner.trpc.chat.deleteChannel.mutate({
        chatId: channel.id,
        confirmation: 'purge-fails',
        serverId,
    });

    expect(
        await sql`
            select deleted_at is not null as deleted,
                (select count(*)::int from triggers where id = 'trg_purge_fails') as triggers,
                (select count(*)::int from reminders where id = 'rem_purge_fails') as reminders
            from chats where id = ${channel.id}
        `
    ).toEqual([{ deleted: true, reminders: 0, triggers: 0 }]);
    await sql`DROP TRIGGER refuse_channel_purge ON chats`;
});

test('the next sweep purges a deleted channel that still holds a reminder and a Trigger', async () => {
    const { sql } = harness;
    const channel = await createTestChannel(owner, { name: 'swept-later', serverId });
    const { message } = await owner.trpc.chat.send.mutate({
        chatId: channel.id,
        content: 'Watch the build',
        nonce: 'swept-later-request',
        serverId,
    });
    await insertTrigger('trg_swept_later', channel.id, null);
    await sql`INSERT INTO reminders
        (id, server_id, owner_agent_id, anchor_chat_id, anchor_message_id, title,
         fire_at, timezone, status, created_at, updated_at)
        VALUES ('rem_swept_later', ${serverId}, ${agentId}, ${channel.id}, ${message.id},
            'Check the build', now() + interval '1 hour', 'UTC', 'scheduled', now(), now())`;
    await sql`
        update chats set deleted_at = now(), deleted_by_user_id = (
            select user_id from server_memberships where server_id = ${serverId} and role = 'owner'
        )
        where id = ${channel.id}
    `;

    const connection = await connectHausDatabase(harness.databaseUrl);
    try {
        const root = await openAttachmentRoot(harness.attachmentRoot, runtime);
        await purgeDeletedChannels(connection.db, root);
    } finally {
        await connection.close();
    }

    expect(
        await sql`
            select (select count(*)::int from chats where id = ${channel.id}) as chats,
                (select count(*)::int from triggers where id = 'trg_swept_later') as triggers,
                (select count(*)::int from reminders where id = 'rem_swept_later') as reminders
        `
    ).toEqual([{ chats: 0, reminders: 0, triggers: 0 }]);
});

async function insertTrigger(id: string, anchorChatId: string, removedAt: Date | null) {
    await harness.sql`INSERT INTO triggers
        (id, server_id, owner_agent_id, anchor_chat_id, kind, status, title, secret_hash,
         created_at, updated_at, deleted_at)
        VALUES (${id}, ${serverId}, ${agentId}, ${anchorChatId}, 'webhook',
            ${removedAt ? 'disabled' : 'armed'}, 'Anchored trigger', 'unused', now(), now(),
            ${removedAt})`;
}
