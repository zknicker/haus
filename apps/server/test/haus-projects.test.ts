import { afterAll, beforeAll, expect, test } from 'bun:test';
import { createHausClient, type HausClient } from './haus-client.ts';
import { type HausServerHarness, startHausServerHarness } from './haus-server-harness.ts';
import { createTestProject } from './project.fixture.ts';
import { captureAllTopics, publishedSince } from './realtime-capture.ts';

let harness: HausServerHarness;
let owner: HausClient;
let serverId: string;

beforeAll(async () => {
    harness = await startHausServerHarness();
    owner = createHausClient(harness, await harness.humans.mintSessionToken('user_projects'));
    serverId = (
        await owner.trpc.server.create.mutate({ displayName: 'Projects', slug: 'projects' })
    ).id;
});

afterAll(async () => {
    owner.close();
    await harness.close();
});

function refusedWith(code: 'PROJECT_KEY_FIXED' | 'PROJECT_NAME_TAKEN' | 'TASK_KEY_TAKEN') {
    return expect.objectContaining({ data: expect.objectContaining({ project: { code } }) });
}

const listed = async (projectId: string) =>
    (await owner.trpc.project.list.query({ serverId })).find(({ id }) => id === projectId);

test('a new Server holds no Project', async () => {
    expect(await owner.trpc.project.list.query({ serverId })).toEqual([]);
});

test('a person creates a Project with a chosen key or one the key rule allocates', async () => {
    const chatsBefore = await owner.trpc.chat.list.query({ serverId });
    const chosen = await createTestProject(owner, {
        color: 'teal',
        description: 'Keeps the doors shut',
        key: 'SEC',
        name: 'security',
        serverId,
    });
    expect(chosen).toMatchObject({
        archivedAt: null,
        color: 'teal',
        defaultMachine: null,
        description: 'Keeps the doors shut',
        homeAgentIds: [],
        icon: null,
        key: 'SEC',
        keyEditable: true,
        name: 'security',
        serverId,
    });
    expect(await listed(chosen.id)).toEqual(chosen);
    expect(await owner.trpc.chat.list.query({ serverId })).toEqual(chatsBefore);

    const keys: string[] = [];
    for (const name of ['plan', 'planning', '2027-launch', '--']) {
        keys.push((await createTestProject(owner, { name, serverId })).key);
    }
    expect(keys).toEqual(['PLAN', 'PLAN2', 'P202', 'P2']);
});

test('a key another Project owns is TASK_KEY_TAKEN on create and on update', async () => {
    await createTestProject(owner, { key: 'GEN', name: 'general', serverId });
    await expect(
        createTestProject(owner, { key: 'GEN', name: 'general-two', serverId })
    ).rejects.toEqual(refusedWith('TASK_KEY_TAKEN'));
    expect(
        (await owner.trpc.project.list.query({ serverId })).some(
            (project) => project.name === 'general-two'
        )
    ).toBe(false);

    const ops = await createTestProject(owner, { name: 'ops', serverId });
    await expect(
        owner.trpc.project.update.mutate({ key: 'GEN', projectId: ops.id, serverId })
    ).rejects.toEqual(refusedWith('TASK_KEY_TAKEN'));
});

test('a key changes in place until its ledger numbers something, then it is PROJECT_KEY_FIXED', async () => {
    const web = await createTestProject(owner, { name: 'web', serverId });
    const renamed = await owner.trpc.project.update.mutate({
        key: 'SITE',
        projectId: web.id,
        serverId,
    });
    expect(renamed.project).toMatchObject({
        key: 'SITE',
        keyEditable: true,
        taskKeyId: web.taskKeyId,
    });

    await harness.sql`
        update task_keys set next_number = next_number + 1 where id = ${web.taskKeyId}
    `;
    expect(await listed(web.id)).toMatchObject({ key: 'SITE', keyEditable: false });
    await expect(
        owner.trpc.project.update.mutate({ key: 'WWW', projectId: web.id, serverId })
    ).rejects.toEqual(refusedWith('PROJECT_KEY_FIXED'));
    await expect(
        owner.trpc.project.update.mutate({
            key: 'SITE',
            name: 'site',
            projectId: web.id,
            serverId,
        })
    ).resolves.toMatchObject({ project: { key: 'SITE', name: 'site' } });
});

test('creating and each effective change publish project.updated; a no-op publishes nothing', async () => {
    const beforeCreate = captureAllTopics();
    const { id: projectId } = await createTestProject(owner, { name: 'events', serverId });
    const updated = [{ projectId, serverId, type: 'project.updated' }];
    await expect(publishedSince(beforeCreate, serverId)).resolves.toEqual(updated);

    for (const change of [{ key: 'EVT' }, { name: 'events-renamed' }, { color: 'red' }]) {
        const beforeChange = captureAllTopics();
        await owner.trpc.project.update.mutate({ ...change, projectId, serverId });
        await expect(publishedSince(beforeChange, serverId)).resolves.toEqual(updated);
    }

    const beforeNoop = captureAllTopics();
    await owner.trpc.project.update.mutate({
        color: 'red',
        key: 'EVT',
        name: 'events-renamed',
        projectId,
        serverId,
    });
    await expect(publishedSince(beforeNoop, serverId)).resolves.toEqual([]);
});

test('a Project and a channel can share a name, two Projects cannot', async () => {
    const first = await createTestProject(owner, { name: 'collide-a', serverId });
    await createTestProject(owner, { name: 'collide-b', serverId });
    await expect(createTestProject(owner, { name: 'Collide-B', serverId })).rejects.toEqual(
        refusedWith('PROJECT_NAME_TAKEN')
    );
    await expect(
        owner.trpc.project.update.mutate({ name: 'collide-b', projectId: first.id, serverId })
    ).rejects.toEqual(refusedWith('PROJECT_NAME_TAKEN'));
    await expect(
        owner.trpc.chat.createChannel.mutate({
            agentIds: [],
            name: 'collide-b',
            serverId,
            userIds: [],
        })
    ).resolves.toMatchObject({ chat: { name: 'collide-b' } });
});

test('archiving reserves the key and deletion makes the same ledger available to a custom key', async () => {
    const first = await createTestProject(owner, { key: 'LIFE', name: 'retiring', serverId });
    await owner.trpc.project.archive.mutate({ projectId: first.id, serverId });
    const other = await createTestProject(owner, { name: 'lifestyle', serverId });
    expect(other.key).toBe('LIFE2');
    const custom = { key: 'LIFE', name: 'personal', serverId };
    await expect(createTestProject(owner, custom)).rejects.toEqual(refusedWith('TASK_KEY_TAKEN'));
    await owner.trpc.project.delete.mutate({
        confirmation: 'retiring',
        projectId: first.id,
        serverId,
    });
    expect(await createTestProject(owner, custom)).toMatchObject({
        key: 'LIFE',
        keyEditable: true,
        taskKeyId: first.taskKeyId,
    });
});

test('concurrent creations can only reclaim a deleted key once', async () => {
    const old = await createTestProject(owner, { name: 'alpine', serverId });
    await owner.trpc.project.delete.mutate({
        confirmation: 'alpine',
        projectId: old.id,
        serverId,
    });
    const created = await Promise.all(
        ['alpine-one', 'alpine-two'].map((name) => createTestProject(owner, { name, serverId }))
    );
    expect(created.map(({ key }) => key).sort()).toEqual(['ALPI', 'ALPI2']);
    expect(created.find(({ key }) => key === 'ALPI')?.taskKeyId).toBe(old.taskKeyId);
});
