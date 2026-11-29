import { beforeAll, expect, test } from 'bun:test';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { agentCreationFixture } from './agent-creation-fixture.ts';
import { crewTasks } from './crew-task.fixture.ts';
import type { HausClient } from './haus-client.ts';

const fixture = agentCreationFixture();
let orbit: { token: string };
let bex: HausClient;
const { post, readTask, startCrew, takeQueuedTurn } = crewTasks(fixture, () => orbit);

beforeAll(async () => {
    orbit = await fixture.mintRunner('run_task_reader_state_orbit');
    bex = await fixture.signIn('user_task_reader_bex', ['bex@haus.test']);
    await bex.trpc.server.create.mutate({ displayName: 'Bex Root', slug: 'task-reader-bex-root' });
    const bexUserId = await fixture.readUserId('user_task_reader_bex');
    await fixture.harness.sql`
        insert into server_memberships (id, server_id, user_id, role)
        values ('mem_task_reader_bex', ${fixture.serverId}, ${bexUserId}, 'member')
    `;
    await fixture.harness.sql`
        insert into channel_participants (server_id, chat_id, user_id)
        values (${fixture.serverId}, ${fixture.channelId}, ${bexUserId})
    `;
    await bex.trpc.member.updateProfile.mutate({
        description: null,
        displayName: 'Bex',
        handle: 'bex',
        serverId: fixture.serverId,
    });
});

test('a Task needs only the person it asked, and reads Waiting for everyone', async () => {
    const crew = await startCrew('Pick the launch date.');
    const runId = await takeQueuedTurn(crew);
    await post(crew, runId, '@bex Tuesday or Thursday?');
    expect(await readTask(crew)).toMatchObject({
        activity: 'waiting',
        followed: false,
        needsYou: false,
    });
    const asked = { activity: 'waiting', followed: true, needsYou: true };
    expect(await readAsBex(crew.id)).toMatchObject(asked);
    expect(await listAsBex(crew.id)).toMatchObject(asked);
    await fixture.owner.trpc.chat.send.mutate({
        chatId: crew.chatId,
        content: 'Thursday.',
        nonce: createOpaqueId('non'),
        serverId: fixture.serverId,
    });
    expect((await readTask(crew)).followed).toBe(true);
    expect((await readAsBex(crew.id)).needsYou).toBe(false);
});

test('a filed Task is followed by the person who filed it', async () => {
    const { task } = await fixture.owner.trpc.task.create.mutate({
        projectId: fixture.channelId,
        serverId: fixture.serverId,
        title: 'Audit the billing exports',
    });
    expect(task).toMatchObject({ followed: true, needsYou: false });
    expect((await readAsBex(task.id)).followed).toBe(false);
    expect((await listAsBex(task.id))?.followed).toBe(false);
});

async function readAsBex(taskId: string) {
    return await bex.trpc.task.get.query({ serverId: fixture.serverId, taskId });
}

async function listAsBex(taskId: string) {
    const tasks = await bex.trpc.task.list.query({ serverId: fixture.serverId });
    return tasks.find((task) => task.id === taskId);
}
