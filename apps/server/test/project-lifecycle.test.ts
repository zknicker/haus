import { afterAll, beforeAll, expect, test } from 'bun:test';
import { agentCreationFixture } from './agent-creation.fixture.ts';
import { createTestChannel } from './channel.fixture.ts';
import type { HausClient } from './haus-client.ts';
import { createTestProject } from './project.fixture.ts';
import { startTestTask } from './task-place.fixture.ts';

const fixture = agentCreationFixture();
const forbidden = { data: { code: 'FORBIDDEN' } };
let bea: HausClient;

beforeAll(async () => {
    bea = await fixture.signIn('user_project_lifecycle_bea', ['bea-projects@haus.test']);
    const { token } = await fixture.owner.trpc.invitation.create.mutate({
        email: 'bea-projects@haus.test',
        serverId: fixture.serverId,
    });
    await bea.trpc.invitation.accept.mutate({ token });
});

afterAll(() => {
    bea?.close();
});

test('any Server member edits a Project, and only an Owner or Admin archives, restores or deletes it', async () => {
    const { owner, serverId } = fixture;
    const { id: projectId } = await createTestProject(bea, { name: 'shared-work', serverId });
    const target = { projectId, serverId };
    await expect(
        bea.trpc.project.update.mutate({ ...target, color: 'teal' })
    ).resolves.toMatchObject({ project: { color: 'teal' } });

    const removal = { ...target, confirmation: 'shared-work' };
    await expect(bea.trpc.project.archive.mutate(target)).rejects.toMatchObject(forbidden);
    await expect(bea.trpc.project.delete.mutate(removal)).rejects.toMatchObject(forbidden);
    await owner.trpc.project.archive.mutate(target);
    await expect(bea.trpc.project.unarchive.mutate(target)).rejects.toMatchObject(forbidden);

    await expect(
        owner.trpc.project.delete.mutate({ ...removal, confirmation: 'Shared-work' })
    ).rejects.toThrow('Type the Project name exactly to delete it.');
    await expect(owner.trpc.project.delete.mutate(removal)).resolves.toEqual(target);
    await expect(owner.trpc.project.unarchive.mutate(target)).rejects.toMatchObject({
        data: { code: 'NOT_FOUND' },
    });
});

test('a person outside the Server neither sees nor changes a Project', async () => {
    const { outsider, serverId } = fixture;
    const target = { projectId: fixture.projectId, serverId };
    for (const attempt of [
        () => outsider.trpc.project.list.query({ serverId }),
        () => outsider.trpc.project.create.mutate({ name: 'intruder', serverId }),
        () => outsider.trpc.project.update.mutate({ ...target, name: 'taken' }),
        () => outsider.trpc.project.archive.mutate(target),
        () => outsider.trpc.project.delete.mutate({ ...target, confirmation: 'product' }),
        () => outsider.trpc.project.setDefaultMachine.mutate({ ...target, computerId: null }),
    ]) {
        await expect(attempt()).rejects.toMatchObject(forbidden);
    }
    await expect(
        outsider.trpc.project.update.mutate({
            name: 'taken',
            projectId: fixture.projectId,
            serverId: fixture.otherServerId,
        })
    ).rejects.toMatchObject({ data: { code: 'NOT_FOUND' } });
});

test('an archived Project refuses new work until it is restored, and its Tasks stay readable', async () => {
    const { owner, peerAgentId: agentId, serverId } = fixture;
    const { id: projectId } = await createTestProject(owner, { name: 'winter', serverId });
    const task = await startTask(projectId, 'Clear the snow');
    const target = { projectId, serverId };
    await owner.trpc.project.archive.mutate(target);

    for (const attempt of [
        () => owner.trpc.project.update.mutate({ ...target, color: 'red' }),
        () => owner.trpc.agent.setHome.mutate({ ...target, agentId }),
        () => owner.trpc.task.create.mutate({ ...target, title: 'Too late' }),
        () => say(task.chatId, 'Too late'),
    ]) {
        await expect(attempt()).rejects.toMatchObject({
            data: { code: 'CONFLICT' },
            message: 'This Project is archived. Restore it before adding new work.',
        });
    }
    await expect(
        owner.trpc.chat.messages.query({ chatId: task.chatId, serverId })
    ).resolves.toMatchObject({ messages: [] });

    await expect(owner.trpc.project.unarchive.mutate(target)).resolves.toMatchObject({
        project: { archivedAt: null },
    });
    await say(task.chatId, 'Back to it');
});

test('archiving and deleting a Project leave the channel of the same name alone', async () => {
    const { orbitAgentId, owner, serverId } = fixture;
    const { id: projectId } = await createTestProject(owner, { name: 'harbor', serverId });
    const channel = await createTestChannel(owner, {
        agentIds: [orbitAgentId],
        name: 'harbor',
        serverId,
    });
    await say(channel.id, 'Tide is out');
    const before = await readChannel(channel.id);
    const target = { projectId, serverId };

    await owner.trpc.project.archive.mutate(target);
    expect(await readChannel(channel.id)).toEqual(before);
    await owner.trpc.project.delete.mutate({ ...target, confirmation: 'harbor' });
    expect(await readChannel(channel.id)).toEqual(before);
});

test('deleting a Project removes the files, reminders, triggers, follows and links of its Tasks', async () => {
    const { harness, orbitAgentId, owner, ownerUserId, serverId } = fixture;
    const { id: projectId } = await createTestProject(owner, { name: 'quarry', serverId });
    const task = await startTask(projectId, 'Move the stone');
    const kept = await startTask(fixture.projectId, 'Stays put');
    const file = await upload(task.chatId, 'stone.txt');
    const message = await say(task.chatId, 'Look at this', [file]);
    for (const { chatId, id, name } of [
        { ...task, name: 'gone' },
        { ...kept, name: 'kept' },
    ]) {
        const anchorId =
            chatId === task.chatId ? message : await say(chatId, 'Keep an eye on this');
        await harness.sql`
            insert into reminders (id, server_id, owner_agent_id, anchor_chat_id,
                anchor_message_id, title, fire_at, timezone, status, created_at, updated_at)
            values (${`rem_quarry_${name}`}, ${serverId}, ${orbitAgentId}, ${chatId}, ${anchorId},
                'Check', now() + interval '1 hour', 'UTC', 'scheduled', now(), now())`;
        await harness.sql`
            insert into triggers (id, server_id, owner_agent_id, anchor_chat_id, kind, status,
                title, secret_hash, created_at, updated_at)
            values (${`trg_quarry_${name}`}, ${serverId}, ${orbitAgentId}, ${chatId}, 'webhook',
                'armed', 'Check', ${name}, now(), now())`;
        await harness.sql`
            insert into agent_task_follows
                (server_id, agent_id, task_chat_id, task_chat_kind, followed)
            values (${serverId}, ${orbitAgentId}, ${chatId}, 'task', true)`;
        await harness.sql`
            insert into task_follows (server_id, user_id, task_chat_id, task_chat_kind, followed)
            values (${serverId}, ${ownerUserId}, ${chatId}, 'task', true)
            on conflict do nothing`;
        await harness.sql`
            insert into task_pull_requests (server_id, task_id, repository, number)
            values (${serverId}, ${id}, 'acme/quarry', 7)`;
    }
    expect((await download(file)).status).toBe(200);

    await owner.trpc.project.delete.mutate({ confirmation: 'quarry', projectId, serverId });

    expect((await download(file)).status).toBe(404);
    expect(await countTaskWork(task)).toEqual(none);
    expect(await countTaskWork(kept)).toEqual({ ...one, attachments: 0 });
});

test('moving a Captain’s home opens that Project’s Tasks as read and changes no channel', async () => {
    const { harness, owner, peerAgentId: agentId, serverId } = fixture;
    const members = () => harness.sql`
        select chat_id, user_id, agent_id from channel_members
        where server_id = ${serverId} order by chat_id, user_id, agent_id`;
    const [north, south] = [
        await createTestProject(owner, { name: 'north', serverId }),
        await createTestProject(owner, { name: 'south', serverId }),
    ];
    const northTask = await startTask(north.id, 'Map the ridge');
    const southTask = await startTask(south.id, 'Map the marsh');
    for (const { chatId } of [northTask, northTask, southTask]) {
        await say(chatId, 'Earlier work');
    }
    await createTestChannel(owner, { name: 'north', serverId });
    const reads = () => harness.sql`
        select chat_id, sequence::int from agent_chat_reads
        where agent_id = ${agentId} order by updated_at`;
    const [membersBefore, readsBefore] = [await members(), await reads()];

    await owner.trpc.agent.setHome.mutate({ agentId, projectId: north.id, serverId });

    expect(await members()).toEqual(membersBefore);
    expect(await reads()).toEqual([...readsBefore, { chat_id: northTask.chatId, sequence: 2 }]);
});

const one = {
    attachments: 1,
    captain_follows: 1,
    chats: 1,
    person_follows: 1,
    pull_requests: 1,
    reminders: 1,
    tasks: 1,
    triggers: 1,
};
const none = Object.fromEntries(Object.keys(one).map((name) => [name, 0]));

async function countTaskWork(task: { chatId: string; id: string }) {
    const [row] = (await fixture.harness.sql`
        select
            (select count(*)::int from attachments where chat_id = ${task.chatId}) as attachments,
            (select count(*)::int from agent_task_follows where task_chat_id = ${task.chatId})
                as captain_follows,
            (select count(*)::int from chats where id = ${task.chatId}) as chats,
            (select count(*)::int from task_follows where task_chat_id = ${task.chatId})
                as person_follows,
            (select count(*)::int from task_pull_requests where task_id = ${task.id})
                as pull_requests,
            (select count(*)::int from reminders where anchor_chat_id = ${task.chatId})
                as reminders,
            (select count(*)::int from tasks where id = ${task.id}) as tasks,
            (select count(*)::int from triggers where anchor_chat_id = ${task.chatId}) as triggers
    `) as (typeof one)[];
    return row;
}

async function startTask(projectId: string, title: string) {
    const { channelId, harness, owner, serverId } = fixture;
    return await startTestTask(harness, owner, { channelId, projectId, serverId, title });
}

async function say(chatId: string, content: string, attachmentIds: string[] = []) {
    const { message } = await fixture.owner.trpc.chat.send.mutate({
        attachmentIds,
        chatId,
        content,
        nonce: crypto.randomUUID(),
        serverId: fixture.serverId,
    });
    return message.id;
}

async function readChannel(chatId: string) {
    const [members, messages, chat] = [
        await fixture.harness.sql`
            select user_id, agent_id from channel_members
            where chat_id = ${chatId} order by user_id, agent_id`,
        await fixture.harness.sql`select id, content from chat_messages where chat_id = ${chatId}`,
        await fixture.harness.sql`
            select name, archived_at, deleted_at from chats where id = ${chatId}`,
    ];
    expect([chat.length, members.length, messages.length]).toEqual([1, 2, 1]);
    return { chat, members, messages };
}

async function upload(chatId: string, filename: string) {
    const { attachmentId } = await fixture.owner.trpc.attachment.reserve.mutate({
        chatId,
        filename,
        mediaType: 'text/plain',
        nonce: `upload-${filename}`,
        serverId: fixture.serverId,
    });
    const response = await requestFile(attachmentId, {
        body: new TextEncoder().encode(filename),
        method: 'PUT',
    });
    expect(response.status).toBe(200);
    return attachmentId;
}

function download(attachmentId: string) {
    return requestFile(attachmentId, { method: 'GET' });
}

function requestFile(attachmentId: string, init: { body?: Uint8Array; method: 'GET' | 'PUT' }) {
    return fetch(new URL(`/attachments/${fixture.serverId}/${attachmentId}`, fixture.harness.url), {
        ...init,
        headers: {
            authorization: `Bearer ${fixture.owner.sessionToken}`,
            'content-type': 'application/octet-stream',
            origin: fixture.harness.appOrigin,
        },
    });
}
