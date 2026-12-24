import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { Task } from '@haus/api';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { readRunnerSessionPolicy } from '../src/server-agents/agent-session-policy.ts';
import { agentCreationFixture } from './agent-creation.fixture.ts';

const fixture = agentCreationFixture();
type Runner = Awaited<ReturnType<typeof fixture.mintRunner>>;

const renamePath = '/api/agent/tasks/rename';
let connection: HausConnection;

beforeAll(async () => {
    connection = await connectHausDatabase(fixture.harness.databaseUrl);
});

afterAll(async () => {
    await connection.close();
});

test('a Task a person started names itself, and may again, without disturbing a person’s edit', async () => {
    const { runner, task } = await startAsPerson('Find why the nightly export is slow');
    for (const title of ['Trace the slow export', 'Fix the slow export']) {
        expect(await fixture.post(renamePath, runner, { task: task.shortId, title })).toMatchObject(
            { body: { task: { title } }, status: 200 }
        );
    }
    expect(await readTask(task.id)).toMatchObject({
        title: 'Fix the slow export',
        titleCustom: false,
        version: task.version,
    });
});

test('a name a person chose stays unless the rename says to replace it', async () => {
    const { runner, task } = await startAsPerson('Look into the flaky login test');
    await fixture.owner.trpc.task.update.mutate({
        expectedVersion: task.version,
        patch: { title: 'Login flake' },
        serverId: fixture.serverId,
        taskId: task.id,
    });
    const rename = { task: task.shortId, title: 'Fix the login test' };
    expect(await fixture.post(renamePath, runner, rename)).toMatchObject({
        body: { code: 'TASK_NAME_CHOSEN' },
        status: 409,
    });
    expect(await readTask(task.id)).toMatchObject({ title: 'Login flake' });
    expect(await fixture.post(renamePath, runner, { ...rename, replace: true })).toMatchObject({
        body: { task: { title: 'Fix the login test' } },
        status: 200,
    });
    expect(await readTask(task.id)).toMatchObject({ titleCustom: true });
});

test('a Task renames no other Task', async () => {
    const mine = await startAsPerson('Sort the backlog');
    const other = await startAsPerson('Draft the release notes');
    expect(
        await fixture.post(renamePath, mine.runner, { task: other.task.shortId, title: 'Mine now' })
    ).toMatchObject({ body: { code: 'INVALID_ARG' }, status: 400 });
    expect(await readTask(other.task.id)).toMatchObject({ title: 'Draft the release notes' });
});

test('a name its Captain or an Issue gave stays when the Task tries to name itself', async () => {
    const captain = await fixture.mintRunner('run_rename_captain');
    const crew = await startCrew(captain, { brief: 'Check the backups and say which are old.' });
    expect(
        await fixture.post(renamePath, captain, { task: crew.shortId, title: 'Check backups' })
    ).toMatchObject({ body: { task: { title: 'Check backups' } }, status: 200 });
    const { issue } = await fixture.owner.trpc.issue.create.mutate({
        projectId: fixture.channelId,
        serverId: fixture.serverId,
        state: 'todo',
        title: 'Rotate the signing key',
    });
    const working = await startCrew(captain, { issue: issue.code });
    for (const started of [crew, working]) {
        const task = await readTask(started.id);
        const runner = await mintTaskRunner(task);
        expect(
            await fixture.post(renamePath, runner, { task: task.shortId, title: 'My own idea' })
        ).toMatchObject({ body: { code: 'TASK_NAME_CHOSEN' }, status: 409 });
    }
});

test('its prompt holds a name only once someone chose it', async () => {
    const { runner, task } = await startAsPerson('Compare the two exporters');
    const policyTitle = async () => {
        const policy = await readRunnerSessionPolicy(connection.db, {
            agentId: task.agentId ?? '',
            serverId: fixture.serverId,
        });
        return policy.task?.title;
    };
    await fixture.post(renamePath, runner, { task: task.shortId, title: 'Compare exporters' });
    expect(await policyTitle()).toBeNull();
    await fixture.owner.trpc.task.update.mutate({
        expectedVersion: task.version,
        patch: { title: 'Exporter choice' },
        serverId: fixture.serverId,
        taskId: task.id,
    });
    expect(await policyTitle()).toBe('Exporter choice');
});

async function startAsPerson(prompt: string) {
    const { task } = await fixture.owner.trpc.task.start.mutate({
        computerId: fixture.computerId,
        model: 'gpt-5.6-sol',
        projectId: fixture.channelId,
        prompt,
        requestId: `req_${crypto.randomUUID()}`,
        serverId: fixture.serverId,
    });
    return { runner: await mintTaskRunner(task), task };
}

async function startCrew(captain: Runner, body: { brief?: string; issue?: string }) {
    const reply = await fixture.post('/api/agent/tasks/start', captain, {
        ...body,
        machine: fixture.computerId,
    });
    expect(reply).toMatchObject({ status: 200 });
    const { shortId } = (reply.body as { task: { shortId: string } }).task;
    return await fixture.owner.trpc.task.get.query({ serverId: fixture.serverId, shortId });
}

async function mintTaskRunner(task: Pick<Task, 'agentId' | 'chatId' | 'shortId'>) {
    return await fixture.mintRunner(
        `run_rename_${task.shortId}`,
        task.agentId ?? '',
        task.chatId ?? '',
        false
    );
}

async function readTask(taskId: string) {
    return await fixture.owner.trpc.task.get.query({ serverId: fixture.serverId, taskId });
}
