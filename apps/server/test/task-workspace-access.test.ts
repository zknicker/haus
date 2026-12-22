import { afterAll, beforeAll, expect, test } from 'bun:test';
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
import { repository } from './task-workspace.fixture.ts';

const subject = 'user_workspace_member';
let setup: InvocationHarness;
let computer: FrameClient;
let member: HausClient;
let openProjectId: string;
let closedProjectId: string;

beforeAll(async () => {
    setup = await startInvocationHarness({ slug: 'task-workspace-access' });
    const { owner, serverId } = setup;
    const project = async (name: string) =>
        (await owner.trpc.project.create.mutate({ name, serverId })).chat.id;
    openProjectId = await project('open-door');
    closedProjectId = await project('closed-door');
    member = await addMember(setup.harness, setup, subject);
    await setup.harness.sql`
        insert into channel_participants (server_id, chat_id, user_id)
        values (${serverId}, ${openProjectId}, ${setup.harness.humans.userIdForSubject(subject)})
        on conflict do nothing`;
    computer = await connectComputer(setup.harness, setup.computerCredential);
});

afterAll(async () => {
    computer?.close();
    member?.close();
    await setup?.close();
});

test('a person who cannot open the Task cannot read or run its workspace', async () => {
    const { scope } = await startTask(closedProjectId);
    const refusal = 'You are not a participant in this Chat.';

    await expect(member.trpc.taskWorkspace.get.query(scope)).rejects.toThrow(refusal);
    await expect(member.trpc.taskWorkspace.run.mutate(running(scope))).rejects.toThrow(refusal);
    await expect(
        setup.owner.trpc.taskWorkspace.get.query({ ...scope, taskId: 'tsk_missing' })
    ).rejects.toMatchObject({ data: { code: 'NOT_FOUND' } });
    expect(workspaceRequests()).toEqual([]);
});

test('a Task with no chat has no workspace to open, whoever asks', async () => {
    const { scope } = await startTask(openProjectId);
    await setup.harness.sql`update tasks set chat_id = null where id = ${scope.taskId}`;
    const refused = {
        data: { code: 'FORBIDDEN' },
        message: 'This Task has no chat, so its workspace cannot be opened.',
    };

    for (const { taskWorkspace } of [member.trpc, setup.owner.trpc]) {
        await expect(taskWorkspace.get.query(scope)).rejects.toMatchObject(refused);
        await expect(taskWorkspace.run.mutate(running(scope))).rejects.toMatchObject(refused);
        await expect(
            taskWorkspace.stop.mutate({ ...scope, runId: 'wrun_1' })
        ).rejects.toMatchObject(refused);
        await expect(
            taskWorkspace.output.query({ ...scope, runId: 'wrun_1' })
        ).rejects.toMatchObject(refused);
    }
    expect(workspaceRequests()).toEqual([]);
});

test('a change is announced only to people who can open the Task', async () => {
    const closed = await startTask(closedProjectId);
    const open = await startTask(openProjectId);
    const theirs = collectStream(member.trpc.taskWorkspace.onChanged, {
        serverId: setup.serverId,
    });
    await theirs.started;

    computer.send({ agentId: closed.agentId, type: 'task-workspace-changed' });
    computer.send({ agentId: open.agentId, type: 'task-workspace-changed' });

    expect(await theirs.next()).toEqual(open.scope);
    theirs.stop();
});

async function startTask(projectId: string) {
    const { agentId, taskId } = await seedTaskAgent(setup.harness, {
        captainId: setup.agentId,
        computerId: setup.computerId,
        projectId,
        serverId: setup.serverId,
    });
    await setup.harness.sql`update tasks set repo = ${repository} where id = ${taskId}`;
    return { agentId, scope: { serverId: setup.serverId, taskId } };
}

function running(scope: { serverId: string; taskId: string }) {
    return { ...scope, commandId: 'conductor:Run', repository };
}

function workspaceRequests() {
    return computer.frames.filter(({ type }) => type === 'task-workspace-request');
}
