import { afterAll, beforeAll, expect, test } from 'bun:test';
import { computerProtocolVersion, type TaskWorkspaceAnswer } from '@haus/api';
import { publishAgentLifecycle } from '../src/agent-delivery/lifecycle.ts';
import {
    connectComputer,
    type FrameClient,
    type InvocationHarness,
    startInvocationHarness,
} from './agent-invocations.fixture.ts';
import type { HausClient } from './haus-client.ts';
import { addMember } from './model-connection.fixture.ts';
import { collectStream } from './realtime-stream.ts';
import { seedTaskAgent } from './task-agent.fixture.ts';
import { checkout, exitedOn, repository, run } from './task-workspace.fixture.ts';

const answered = new Set<unknown>();
let setup: InvocationHarness;
let computer: FrameClient;
let teammate: HausClient;
let projectId: string;

beforeAll(async () => {
    setup = await startInvocationHarness({ slug: 'task-workspace' });
    await setup.harness.sql`
        update computers set reported_inventory = reported_inventory || '{"name":"Studio"}'::jsonb
        where id = ${setup.computerId}`;
    const [project] = await setup.harness.sql<{ id: string }[]>`
        select chat_id as id from projects where server_id = ${setup.serverId} limit 1`;
    projectId = project?.id ?? '';
    teammate = await addMember(setup.harness, setup, 'user_workspace_teammate');
    computer = await connectComputer(setup.harness, setup.computerCredential);
});

afterAll(async () => {
    computer?.close();
    teammate?.close();
    await setup?.close();
});

test('a person who cannot open the Task cannot read or run its workspace', async () => {
    const task = await startTask(repository);
    const outsider = await addMember(setup.harness, setup, 'user_workspace_outsider');
    const command = { ...task.scope, commandId: 'conductor:Run', repository };

    await expect(outsider.trpc.taskWorkspace.get.query(task.scope)).rejects.toThrow(
        'You are not a participant in this Chat.'
    );
    await expect(outsider.trpc.taskWorkspace.run.mutate(command)).rejects.toThrow(
        'You are not a participant in this Chat.'
    );
    await expect(
        setup.owner.trpc.taskWorkspace.get.query({ ...task.scope, taskId: 'tsk_missing' })
    ).rejects.toMatchObject({ data: { code: 'NOT_FOUND' } });
    expect(requestsFor(task.agentId)).toEqual([]);
    outsider.close();
});

test('a teammate reads and runs, and only the person who attached the Mac opens its folder', async () => {
    await joinProject('user_workspace_teammate');
    const task = await startTask(repository);
    const neighbor = await startTask(repository);
    const reading = setup.owner.trpc.taskWorkspace.get.query(task.scope);
    await answerNext({
        kind: 'read',
        workspace: {
            apps: ['cursor', 'finder'],
            checkouts: [checkout],
            runs: [
                run,
                exitedOn(13_000, neighbor.agentId, 'wsr_2'),
                exitedOn(3000, 'agt_elsewhere', 'wsr_3'),
            ],
        },
    });
    const view = await reading;

    expect(view).toEqual({
        canOpen: true,
        canRun: true,
        computerId: setup.computerId,
        repository,
        state: 'ready',
        workspace: {
            apps: ['cursor', 'finder'],
            checkouts: [checkout],
            runs: [
                run,
                {
                    ...exitedOn(13_000, null, 'wsr_2'),
                    portTaken: {
                        holder: {
                            kind: 'task',
                            shortId: neighbor.shortId,
                            taskId: neighbor.scope.taskId,
                            title: 'Seeded Task',
                        },
                        port: 13_000,
                    },
                },
                {
                    ...exitedOn(3000, null, 'wsr_3'),
                    portTaken: {
                        holder: { command: 'node', kind: 'process', pid: 41 },
                        port: 3000,
                    },
                },
            ],
        },
    });

    const theirs = teammate.trpc.taskWorkspace.get.query(task.scope);
    await answerNext({
        kind: 'read',
        workspace: { apps: [], checkouts: [checkout], runs: [] },
    });
    expect(await theirs).toMatchObject({ canOpen: false, canRun: true, state: 'ready' });

    const folder = { ...task.scope, app: 'cursor' as const, repository };
    await expect(teammate.trpc.taskWorkspace.open.mutate(folder)).rejects.toThrow(
        'Only the person who attached Studio can open folders on it.'
    );
    const opening = setup.owner.trpc.taskWorkspace.open.mutate(folder);
    const asked = await answerNext({ kind: 'open' });
    expect(await opening).toEqual({ done: true });
    expect(asked.operation).toEqual({
        agentId: task.agentId,
        app: 'cursor',
        kind: 'open',
        repository,
    });
});

test('files, setup, run, output and stop each reach the Mac by Agent and repo, never by path', async () => {
    const { agentId, scope } = await startTask(repository);
    const { taskWorkspace } = setup.owner.trpc;

    const files = taskWorkspace.files.query({ ...scope, query: 'panel', repository });
    const searched = await answerNext({ kind: 'files', paths: ['src/panel.tsx'] });
    expect(await files).toEqual({ paths: ['src/panel.tsx'] });
    expect(searched.operation).toEqual({ agentId, kind: 'files', query: 'panel', repository });

    const settingUp = taskWorkspace.setup.mutate({ ...scope, repository });
    expect((await answerNext({ kind: 'setup' })).operation).toEqual({
        agentId,
        kind: 'setup',
        repository,
    });
    expect(await settingUp).toEqual({ done: true });

    const command = { commandId: 'conductor:Run', repository };
    const starting = taskWorkspace.run.mutate({ ...scope, ...command });
    expect((await answerNext({ kind: 'run', run })).operation).toEqual({
        agentId,
        kind: 'run',
        ...command,
    });
    expect(await starting).toEqual({ run });

    const output = taskWorkspace.output.query({ ...scope, runId: run.id });
    await answerNext({ kind: 'output', text: 'ready\n' });
    expect(await output).toEqual({ text: 'ready\n' });

    const stopping = taskWorkspace.stop.mutate({ ...scope, runId: run.id });
    await answerNext({ error: 'That run is no longer listed on this Mac.', kind: 'failed' });
    await expect(stopping).rejects.toThrow('That run is no longer listed on this Mac.');

    await expect(
        taskWorkspace.files.query({ ...scope, query: '', repository: '../../secrets' })
    ).rejects.toMatchObject({ data: { code: 'BAD_REQUEST' } });
});

test('a Task with no repo and no checkout says so', async () => {
    const task = await startTask(null);
    const reading = setup.owner.trpc.taskWorkspace.get.query(task.scope);
    await answerNext({ kind: 'read', workspace: { apps: [], checkouts: [], runs: [] } });

    expect(await reading).toEqual({ repository: null, state: 'no-repo' });
});

test('a change on the Mac and a settled turn each announce the Task', async () => {
    const task = await startTask(repository);
    const stream = collectStream(setup.owner.trpc.taskWorkspace.onChanged, {
        serverId: setup.serverId,
    });
    await stream.started;

    computer.send({ agentId: task.agentId, type: 'task-workspace-changed' });
    expect(await stream.next()).toEqual(task.scope);
    publishAgentLifecycle({
        agentId: task.agentId,
        chatId: task.chatId,
        outcome: 'completed',
        phase: 'settled',
        runId: 'run_workspace_settled',
        serverId: setup.serverId,
    });
    expect(await stream.next()).toEqual(task.scope);
    stream.stop();
});

test('an archived Task starts nothing, and a Mac still running it is told to stop', async () => {
    const task = await startTask(repository);
    await setup.owner.trpc.task.archive.mutate({ ...task.scope, expectedVersion: 1 });
    const archive = await computer.next(
        (frame) => frame.type === 'task-archive' && frame.agentId === task.agentId
    );
    const command = { ...task.scope, commandId: 'conductor:Run', repository };
    await expect(setup.owner.trpc.taskWorkspace.run.mutate(command)).rejects.toThrow(
        'This Task is archived. Send it a message to restore it first.'
    );

    computer.send({ agentId: task.agentId, type: 'task-workspace-changed' });
    expect(
        await computer.next(
            (frame) =>
                frame !== archive && frame.type === 'task-archive' && frame.agentId === task.agentId
        )
    ).toEqual(archive);
});

test('an offline or out-of-date Mac is a state to show, and an action there says why', async () => {
    const task = await startTask(repository);
    await disconnectComputer();
    const { taskWorkspace } = setup.owner.trpc;

    expect(await taskWorkspace.get.query(task.scope)).toEqual({ repository, state: 'offline' });
    await expect(taskWorkspace.setup.mutate({ ...task.scope, repository })).rejects.toThrow(
        "Studio is offline. It must be online to reach this Task's folder."
    );

    computer = await connectComputer(
        setup.harness,
        setup.computerCredential,
        computerProtocolVersion - 1
    );
    expect(await taskWorkspace.get.query(task.scope)).toEqual({ repository, state: 'outdated' });
    await expect(taskWorkspace.setup.mutate({ ...task.scope, repository })).rejects.toThrow(
        'Studio needs an up-to-date Haus Computer.'
    );
});

async function startTask(repo: string | null) {
    const seeded = await seedTaskAgent(setup.harness, {
        captainId: setup.agentId,
        computerId: setup.computerId,
        projectId,
        serverId: setup.serverId,
    });
    await setup.harness.sql`update tasks set repo = ${repo} where id = ${seeded.taskId}`;
    return { ...seeded, scope: { serverId: setup.serverId, taskId: seeded.taskId } };
}

async function joinProject(subject: string) {
    await setup.harness.sql`
        insert into channel_participants (server_id, chat_id, user_id)
        values (${setup.serverId}, ${projectId}, ${setup.harness.humans.userIdForSubject(subject)})
        on conflict do nothing`;
}

async function disconnectComputer() {
    const stream = collectStream(setup.owner.trpc.computer.onUpdated, { serverId: setup.serverId });
    await stream.started;
    computer.close();
    await stream.next();
    stream.stop();
}

async function answerNext(answer: TaskWorkspaceAnswer) {
    const request = await computer.next(
        (frame) => frame.type === 'task-workspace-request' && !answered.has(frame.requestId)
    );
    answered.add(request.requestId);
    computer.send({ answer, requestId: request.requestId, type: 'task-workspace-result' });
    return request;
}

function requestsFor(agentId: string) {
    return computer.frames.filter(
        (frame) =>
            frame.type === 'task-workspace-request' &&
            (frame.operation as { agentId: string }).agentId === agentId
    );
}
