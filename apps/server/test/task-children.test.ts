import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { Task } from '@haus/api';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { readRunnerSessionPolicy } from '../src/server-agents/agent-session-policy.ts';
import { settleCrewTurn } from '../src/tasks/crew-finish.ts';
import { readTurnSteerer } from '../src/tasks/task-steerer.ts';
import { agentCreationFixture } from './agent-creation.fixture.ts';
import { crewTasks } from './crew-task.fixture.ts';

const fixture = agentCreationFixture();
const { call, takeQueuedTurn, post } = crewTasks(fixture, () => {
    throw new Error('No Captain in this workflow.');
});
let connection: HausConnection;
beforeAll(async () => {
    connection = await connectHausDatabase(fixture.harness.databaseUrl);
    await fixture.harness
        .sql`insert into repos (server_id, repository) values (${fixture.serverId}, 'haus/web'), (${fixture.serverId}, 'haus/api')`;
});
afterAll(async () => {
    await connection.close();
});

async function settle(agentId: string, runId: string, status: 'completed' | 'failed') {
    await connection.db.transaction(async (tx) => {
        const run = { agentId, runId, serverId: fixture.serverId };
        const steerer = await readTurnSteerer(tx, run);
        await settleCrewTurn(tx, { ...run, status, steerer });
    });
}

test('Home → parallel children → steer one → both results wake the parent only once, and a person’s follow-up does not', async () => {
    const parent = await home();
    const runner = await asTask(parent);
    const first = await child(runner, 'Fix the importer', 'req-importer');
    const second = await child(runner, 'Cover duplicate deliveries', 'req-tests');
    const { serverId } = parent;
    expect(first).toMatchObject({
        captainId: null,
        computerId: parent.computerId,
        model: parent.model,
        createdBy: { kind: 'agent', agentId: parent.agentId },
        parentTask: { id: parent.id, title: parent.title },
        projectId: parent.projectId,
        origin: { chatId: parent.chatId },
    });
    expect(second.origin).toEqual(first.origin);
    expect(first.chatId).not.toBe(second.chatId);
    const policy = await readRunnerSessionPolicy(connection.db, {
        serverId,
        agentId: first.agentId,
    });
    expect(policy.task).toMatchObject({
        parentTaskShortId: parent.shortId,
        repo: { name: 'haus/web', ref: 'release' },
    });
    const chat = await fixture.owner.trpc.chat.messages.query({ serverId, chatId: parent.chatId });
    expect(chat.tasks.map((t) => t.taskId)).toEqual([first.id, second.id]);
    expect(chat.messages[0]?.id).toBe(first.origin?.messageId);
    expect(first.parentTask?.originSequence).toBe(chat.messages[0]?.sequence);
    const steer = { task: first.shortId, body: 'Leave the backfill alone.', delivery: 'steer' };
    expect(await call(await asTask(second), '/api/agent/tasks/send', steer)).toMatchObject({
        status: 403,
    });
    expect(await call(runner, '/api/agent/tasks/send', steer)).toMatchObject({ status: 200 });
    const messages = await fixture.owner.trpc.chat.messages.query({
        serverId,
        chatId: first.chatId,
    });
    expect(messages.messages.map((m) => m.content)).toEqual([first.title, steer.body]);
    const runId = await takeQueuedTurn(first);
    await post(first, runId, 'Fixed the importer.');
    await settle(first.agentId, runId, 'completed');
    await settle(first.agentId, runId, 'completed');
    await settle(second.agentId, runId, 'failed');
    await fixture.owner.trpc.chat.send.mutate({
        chatId: first.chatId,
        content: 'Also skip the archived rows.',
        nonce: createOpaqueId('non'),
        serverId,
    });
    const personRun = await takeQueuedTurn(first);
    await post(first, personRun, 'Skipped them.');
    await settle(first.agentId, personRun, 'completed');
    const notices = () =>
        fixture.harness
            .sql`select content from agent_inbox where agent_id=${parent.agentId} and source='crew_finish' and state='queued'`;
    expect((await notices()).map((row) => JSON.parse(row.content).ending).sort()).toEqual([
        'failed',
        'finished',
    ]);
    await fixture.owner.trpc.task.archive.mutate({
        serverId,
        taskId: parent.id,
        expectedVersion: parent.version,
    });
    expect(await notices()).toHaveLength(0);
});

test('a child cannot move work to a different Machine or take over the Issue', async () => {
    const runner = await asTask(await home());
    for (const overrides of [{ machine: 'elsewhere' }, { issue: 'WEB-1' }]) {
        const response = await call(runner, '/api/agent/tasks/start', {
            brief: 'Check the importer.',
            ...overrides,
        });
        expect(response).toMatchObject({ status: 403, body: { code: 'TASK_START_SCOPE' } });
    }
});

test('a child starts in its parent’s repo and ref, or in any repo on the list, or in none', async () => {
    const runner = await asTask(await home());
    const startedIn = async (repo: Record<string, string | null>) => {
        const title = `Check ${repo.repo} at ${repo.ref}`;
        await started(runner, { brief: 'Check it.', title, ...repo });
        const [task] = await fixture.harness
            .sql`select repo, repo_ref from tasks where title = ${title}`;
        return task;
    };
    expect(await startedIn({ repo: null })).toEqual({ repo: null, repo_ref: null });
    const unlisted = await call(runner, '/api/agent/tasks/start', {
        brief: 'Check another one.',
        repo: 'haus/unlisted',
    });
    expect(unlisted.status).toBe(400);
    expect(await startedIn({ repo: 'haus/api' })).toEqual({ repo: 'haus/api', repo_ref: null });
    expect(await startedIn({ ref: 'main', repo: 'haus/web' })).toEqual({
        repo: 'haus/web',
        repo_ref: 'main',
    });
    expect(await startedIn({ repo: 'haus/web' })).toEqual({
        repo: 'haus/web',
        repo_ref: 'release',
    });
});

test('the server serializes the last child slot, permits retries and blocks third-level delegation', async () => {
    const parent = await home();
    const runner = await asTask(parent);
    const first = await child(runner, 'First', 'req-first');
    const nested = await child(await asTask(first), 'Nested', 'req-nested');
    const denied = await call(await asTask(nested), '/api/agent/tasks/start', {
        brief: 'Too deep',
    });
    expect(denied).toMatchObject({ status: 403, body: { code: 'TASK_START_SCOPE' } });
    const starts = await Promise.all(
        ['Second', 'Third', 'Fourth', 'Fifth'].map((brief) =>
            call(runner, '/api/agent/tasks/start', { brief })
        )
    );
    expect(starts.filter((r) => r.body.state === 'started')).toHaveLength(3);
    expect(starts.filter((r) => r.status === 400)).toHaveLength(1);
    expect((await child(runner, 'Retry', 'req-first')).id).toBe(first.id);
});

test('stop preserves the tree for steering, archive closes it and the parent must be restored first', async () => {
    const root = await home();
    const runner = await asTask(root);
    const first = await child(runner, 'First child', 'req-tree-first');
    const second = await child(await asTask(first), 'Nested child', 'req-tree-nested');
    const { serverId } = root;
    const { trpc } = fixture.owner;
    const get = (taskId: string) => trpc.task.get.query({ serverId, taskId });
    await trpc.agent.stop.mutate({ agentId: root.agentId, serverId });
    for (const item of [root, first, second]) {
        expect(await get(item.id)).toMatchObject({ activity: 'idle', archivedAt: null });
    }
    await trpc.chat.send.mutate({
        serverId,
        chatId: root.chatId,
        content: 'Please resume.',
        nonce: createOpaqueId('non'),
    });
    expect(
        await call(runner, '/api/agent/tasks/send', { task: first.shortId, body: 'Resume.' })
    ).toMatchObject({ status: 200 });
    expect((await get(first.id)).activity).not.toBe('idle');
    await trpc.task.archive.mutate({ serverId, taskId: root.id, expectedVersion: root.version });
    for (const item of [root, first, second]) {
        expect((await get(item.id)).archivedAt).not.toBeNull();
    }
    const nested = await get(second.id);
    await expect(
        trpc.task.unarchive.mutate({ serverId, taskId: nested.id, expectedVersion: nested.version })
    ).rejects.toThrow('restore the parent');
    await expect(
        trpc.chat.send.mutate({
            serverId,
            chatId: second.chatId,
            content: 'Hello',
            nonce: createOpaqueId('non'),
        })
    ).rejects.toThrow();
    expect((await get(second.id)).archivedAt).not.toBeNull();
});

async function home() {
    const { task } = await fixture.owner.trpc.task.start.mutate({
        computerId: fixture.computerId,
        model: 'gpt-5.6-sol',
        projectId: fixture.projectId,
        prompt: 'Parallelize the importer fix and retry coverage.',
        repo: 'haus/web',
        ref: 'release',
        requestId: createOpaqueId('tsr'),
        serverId: fixture.serverId,
    });
    return place(task);
}

function place(task: Task) {
    if (!task.agentId || !task.chatId) {
        throw new Error('Expected a running Task.');
    }
    return { ...task, agentId: task.agentId, chatId: task.chatId };
}

async function asTask(task: ReturnType<typeof place>) {
    return await fixture.mintRunner(createOpaqueId('run'), task.agentId, task.chatId, false);
}

async function child(runner: { token: string }, brief: string, requestId: string) {
    const reply = await started(runner, { brief, title: brief, requestId });
    const { shortId } = reply.body.task as { shortId: string };
    return place(await fixture.owner.trpc.task.get.query({ serverId: fixture.serverId, shortId }));
}

async function started(runner: { token: string }, body: Record<string, string | null>) {
    const path = '/api/agent/tasks/start';
    const start = await call(runner, path, body);
    const reply =
        start.body.state === 'held'
            ? await call(runner, path, { sendDraft: true, target: start.body.target })
            : start;
    expect(reply.body).toMatchObject({ state: 'started' });
    return reply;
}
