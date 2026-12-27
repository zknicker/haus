import { afterAll, beforeAll, expect, test } from 'bun:test';
import { tickReminders } from '../src/reminders/scheduler.ts';
import { testSqlAgentHome } from './agent-home.ts';
import { createTestChannel } from './channel.fixture.ts';
import { type NotificationFixture, startNotificationFixture } from './notification.fixture.ts';
import { captureAllTopics, publishedSince } from './realtime-capture.ts';
import { recordingWires } from './reminder-scheduler-wires.ts';
import { seedTaskAgent } from './task-agent.fixture.ts';

let fixture: NotificationFixture;

beforeAll(async () => {
    fixture = await startNotificationFixture();
});

afterAll(async () => {
    await fixture.close();
});

test('someone added starts at the last message, and no one is woken', async () => {
    const { orbitAgentId, peer, peerUserId } = fixture;
    const channel = await open('quiet-add');
    for (const content of ['First.', 'Second.', 'Third.']) {
        await say(channel.id, content);
    }
    const realtime = captureAllTopics();

    await add(channel.id, { agentIds: [orbitAgentId], userIds: [peerUserId] });

    expect(await publishedSince(realtime, fixture.serverId)).toMatchObject([
        { action: 'updated', chatId: channel.id, type: 'chat.lifecycle' },
    ]);
    realtime.stop();
    expect(await inboxOf(orbitAgentId, channel.id)).toEqual([]);
    expect(await agentReadPosition(orbitAgentId, channel.id)).toBe(3);
    expect(await listed(peer, channel.id)).toMatchObject({ unreadCount: 0 });

    await say(channel.id, 'Fourth.');
    expect(await inboxOf(orbitAgentId, channel.id)).toHaveLength(1);
    expect(await listed(peer, channel.id)).toMatchObject({ unreadCount: 1 });
});

test('adding a member again changes nothing', async () => {
    const { orbitAgentId, peer, peerUserId } = fixture;
    const channel = await open('add-twice');
    await add(channel.id, { agentIds: [orbitAgentId], userIds: [peerUserId] });
    await say(channel.id, 'Unread by both.');
    const realtime = captureAllTopics();

    const again = await add(channel.id, { agentIds: [orbitAgentId], userIds: [peerUserId] });

    expect(again.chat.participantAgentIds).toEqual([orbitAgentId]);
    expect(await publishedSince(realtime, fixture.serverId)).toEqual([]);
    realtime.stop();
    expect(await agentReadPosition(orbitAgentId, channel.id)).toBe(0);
    expect(await listed(peer, channel.id)).toMatchObject({ unreadCount: 1 });
});

test('a channel nobody joined is listed, read and searched by everyone, and counts for no one', async () => {
    const { outsider, serverId } = fixture;
    const channel = await open('window');
    await say(channel.id, 'The glazier comes on Tuesday.');

    expect(await listed(outsider, channel.id)).toMatchObject({
        participantUserIds: [fixture.ownerUserId],
        unreadCount: 0,
    });
    const chat = { chatId: channel.id, serverId };
    expect(await outsider.trpc.chat.get.query(chat)).toMatchObject({ id: channel.id });
    const found = await outsider.trpc.chat.search.query({ query: 'glazier', serverId });
    expect(JSON.stringify(found)).toContain(channel.id);
    const { previews } = await outsider.trpc.chat.unreadPreviews.query({ serverId });
    expect(previews.map(({ chatId }) => chatId)).not.toContain(channel.id);
});

test('a Captain with open work in a channel cannot be removed, and the refusal lists it', async () => {
    const { orbitAgentId, owner, serverId } = fixture;
    const channel = await open('open-work', [orbitAgentId]);
    const { message } = await say(channel.id, 'Watch the importer.');
    const { claim } = await owner.trpc.claim.create.mutate({
        chatId: channel.id,
        content: 'Fix the importer',
        nonce: crypto.randomUUID(),
        serverId,
    });
    await owner.trpc.claim.assign.mutate({
        assignee: { agentId: orbitAgentId },
        expectedVersion: claim.version,
        messageId: claim.messageId,
        serverId,
    });
    await seedReminder('rem_open_work', channel.id, message.id);
    await fixture.harness.sql`
        insert into triggers (
            id, server_id, owner_agent_id, anchor_chat_id, anchor_message_id, title, kind,
            secret_hash, status, created_at, updated_at
        ) values (
            'trg_open_work', ${serverId}, ${orbitAgentId}, ${channel.id}, ${message.id},
            'Build finished', 'webhook', ${'e'.repeat(64)}, 'armed', now(), now()
        )
    `;
    const remove = () =>
        owner.trpc.chat.removeChannelMember.mutate({
            agentId: orbitAgentId,
            chatId: channel.id,
            serverId,
        });

    await expect(remove()).rejects.toMatchObject({
        data: { channel: { code: 'CHANNEL_MEMBER_HAS_WORK' } },
        message:
            '@orbit still has open work in #open-work: reminder “Check the importer”, trigger “Build finished”, Claim #1. Finish or cancel it first.',
    });

    await fixture.harness.sql`
        update reminders set status = 'canceled' where id = 'rem_open_work'
    `;
    await fixture.harness.sql`
        update triggers set status = 'disabled' where id = 'trg_open_work'
    `;
    await fixture.harness.sql`
        update message_claims set status = 'done' where chat_id = ${channel.id}
    `;
    expect((await remove()).chat.participantAgentIds).toEqual([]);
});

test('a retired Captain leaves every channel and cannot be added back', async () => {
    const { owner, scoutAgentId, serverId } = fixture;
    const first = await open('scout-one', [scoutAgentId]);
    const second = await open('scout-two', [scoutAgentId]);
    await owner.trpc.agent.delete.mutate({
        agentId: scoutAgentId,
        confirmation: 'Scout',
        serverId,
    });

    for (const { id } of [first, second]) {
        expect(await listed(owner, id)).toMatchObject({ participantAgentIds: [] });
    }
    await expect(add(first.id, { agentIds: [scoutAgentId] })).rejects.toMatchObject({
        data: { channel: { code: 'CHANNEL_MEMBER_RETIRED' } },
    });
});

test('a Task’s Agent is never added', async () => {
    const { harness, orbitAgentId, serverId } = fixture;
    const channel = await open('captains-only');
    const task = await seedTaskAgent(harness, {
        captainId: orbitAgentId,
        computerId: `cmp_${'n'.repeat(16)}`,
        projectId: await testSqlAgentHome(harness.sql, serverId),
        serverId,
    });

    await expect(add(channel.id, { agentIds: [task.agentId] })).rejects.toMatchObject({
        data: { code: 'FORBIDDEN' },
    });
    expect(await listed(fixture.owner, channel.id)).toMatchObject({ participantAgentIds: [] });
});

test('a reminder fires in an archived channel and leaves it archived', async () => {
    const { database, orbitAgentId, owner, serverId } = fixture;
    const channel = await open('archived-reminder', [orbitAgentId]);
    const { message } = await say(channel.id, 'Look at this later.');
    await seedReminder('rem_archived', channel.id, message.id);
    const chat = { chatId: channel.id, serverId };
    await owner.trpc.chat.archiveChannel.mutate(chat);

    await tickReminders(database.db, { now: () => new Date() }, recordingWires(database).delivery);

    expect(
        await fixture.harness.sql`
            select reminder_id as "reminderId" from reminder_fires
            where reminder_id = 'rem_archived'
        `
    ).toHaveLength(1);
    expect((await owner.trpc.chat.get.query(chat)).archivedAt).toBeString();
});

test('someone removed from the Server is gone from every list of a channel’s members', async () => {
    const { harness, mintRunner, orbitAgentId, outsider, owner, serverId } = fixture;
    const channel = await open('goodbye', [orbitAgentId]);
    const [cass] = await harness.sql`
        select user_id as id from server_memberships where handle = 'cass'
    `;
    await add(channel.id, { userIds: [cass.id] });
    expect(await listed(outsider, channel.id)).toMatchObject({
        participantUserIds: expect.arrayContaining([cass.id]),
    });

    await owner.trpc.member.remove.mutate({ confirmation: 'notify-hq', serverId, userId: cass.id });

    expect(await listed(owner, channel.id)).toMatchObject({
        participantUserIds: [fixture.ownerUserId],
    });
    const { token } = await mintRunner(orbitAgentId, 'run_goodbye', channel.id);
    const read = async (path: string) => {
        const response = await fetch(new URL(path, harness.url), {
            headers: { authorization: `Bearer ${token}` },
        });
        return await response.json();
    };
    const { channels } = (await read('/api/agent/channels')) as {
        channels: Array<{ members: string[]; name: string }>;
    };
    expect(channels.find(({ name }) => name === 'goodbye')?.members).toEqual(['orbit', 'ada']);
    expect(await read('/api/agent/channels/members?target=%23goodbye')).toMatchObject({
        members: [{ handle: 'orbit' }, { handle: 'ada' }],
    });
});

async function open(name: string, agentIds: string[] = []) {
    return await createTestChannel(fixture.owner, { agentIds, name, serverId: fixture.serverId });
}

async function add(chatId: string, members: { agentIds?: string[]; userIds?: string[] }) {
    return await fixture.owner.trpc.chat.addChannelMembers.mutate({
        agentIds: members.agentIds ?? [],
        chatId,
        serverId: fixture.serverId,
        userIds: members.userIds ?? [],
    });
}

async function say(chatId: string, content: string) {
    return await fixture.owner.trpc.chat.send.mutate({
        chatId,
        content,
        nonce: crypto.randomUUID(),
        serverId: fixture.serverId,
    });
}

async function listed(client: NotificationFixture['owner'], chatId: string) {
    const chats = await client.trpc.chat.list.query({ serverId: fixture.serverId });
    return chats.find(({ id }) => id === chatId);
}

async function inboxOf(agentId: string, chatId: string) {
    return await fixture.harness.sql`
        select id from agent_inbox where agent_id = ${agentId} and chat_id = ${chatId}
    `;
}

async function agentReadPosition(agentId: string, chatId: string) {
    const [row] = await fixture.harness.sql`
        select sequence from agent_chat_reads where agent_id = ${agentId} and chat_id = ${chatId}
    `;
    return Number(row.sequence);
}

async function seedReminder(id: string, chatId: string, messageId: string) {
    await fixture.harness.sql`
        insert into reminders (
            id, server_id, owner_agent_id, anchor_chat_id, anchor_message_id, title, fire_at,
            timezone, status, created_at, updated_at
        ) values (
            ${id}, ${fixture.serverId}, ${fixture.orbitAgentId}, ${chatId}, ${messageId},
            'Check the importer', now() - interval '1 minute', 'UTC', 'scheduled', now(),
            now()
        )
    `;
}
