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

const subject = 'user_dev_servers_member';
let setup: InvocationHarness;
let computer: FrameClient;
let member: HausClient;
let openProjectId: string;
let closedProjectId: string;

beforeAll(async () => {
    setup = await startInvocationHarness({ slug: 'task-dev-servers' });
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

test('a Task lists its own servers, and only the person who attached the Computer can open them', async () => {
    const [one, two] = [await startTask(openProjectId), await startTask(openProjectId)];
    const changes = watch(setup.owner);
    await changes.started;
    report([
        { agentId: one.agentId, port: 3000 },
        { agentId: one.agentId, port: 5173 },
        { agentId: two.agentId, port: 4000 },
    ]);
    await Promise.all([changes.next(), changes.next()]);
    const { computerId } = setup;

    expect(await setup.owner.trpc.devServer.list.query(one.scope)).toEqual({
        canOpen: true,
        computerId,
        ports: [3000, 5173],
    });
    expect(await member.trpc.devServer.list.query(two.scope)).toEqual({
        canOpen: false,
        computerId,
        ports: [4000],
    });
    changes.stop();
});

test('a person who cannot open the Task can neither see nor stop its servers', async () => {
    const [closed, open] = [await startTask(closedProjectId), await startTask(openProjectId)];
    const theirs = watch(member);
    await theirs.started;
    report([
        { agentId: closed.agentId, port: 3000 },
        { agentId: open.agentId, port: 4000 },
    ]);
    const refusal = 'You are not a participant in this Chat.';

    expect(await untilTask(theirs, open.scope.taskId)).not.toContain(closed.scope.taskId);
    await expect(member.trpc.devServer.list.query(closed.scope)).rejects.toThrow(refusal);
    await expect(
        member.trpc.devServer.stop.mutate({ ...closed.scope, port: 3000 })
    ).rejects.toThrow(refusal);
    expect(stops()).toEqual([]);
    theirs.stop();
});

test('Stop asks the Computer for that port of that Task, and says why when it fails', async () => {
    const { agentId, scope } = await startTask(openProjectId);
    const stopping = member.trpc.devServer.stop.mutate({ ...scope, port: 3000 });
    const asked = await computer.next(({ type }) => type === 'dev-server-stop');
    expect(asked.operation).toEqual({ agentId, port: 3000 });
    answer(asked.requestId, { kind: 'stopped' });
    expect(await stopping).toEqual({ stopped: true });

    const failing = member.trpc.devServer.stop.mutate({ ...scope, port: 4000 });
    const again = await computer.next(
        ({ requestId, type }) => type === 'dev-server-stop' && requestId !== asked.requestId
    );
    answer(again.requestId, { error: 'localhost:4000 is still running.', kind: 'failed' });
    await expect(failing).rejects.toMatchObject({
        data: { code: 'CONFLICT' },
        message: 'localhost:4000 is still running.',
    });
});

test('an archived Task that still serves a page is archived on the Computer again', async () => {
    const { agentId, scope } = await startTask(openProjectId);
    await setup.harness.sql`update tasks set archived_at = now() where id = ${scope.taskId}`;
    report([{ agentId, port: 3000 }]);

    expect(await computer.next((frame) => frame.type === 'task-archive')).toMatchObject({
        agentId,
    });
});

test('a Computer that goes offline lists nothing', async () => {
    const { agentId, scope } = await startTask(openProjectId);
    const changes = watch(setup.owner);
    await changes.started;
    report([{ agentId, port: 3000 }]);
    await untilTask(changes, scope.taskId);
    computer.close();
    await untilTask(changes, scope.taskId);

    expect((await setup.owner.trpc.devServer.list.query(scope)).ports).toEqual([]);
    changes.stop();
});

async function startTask(projectId: string) {
    const { agentId, taskId } = await seedTaskAgent(setup.harness, {
        captainId: setup.agentId,
        computerId: setup.computerId,
        projectId,
        serverId: setup.serverId,
    });
    return { agentId, scope: { serverId: setup.serverId, taskId } };
}

function watch(client: HausClient) {
    return collectStream(client.trpc.devServer.onChanged, { serverId: setup.serverId });
}

async function untilTask(changes: ReturnType<typeof watch>, taskId: string) {
    const seen: string[] = [];
    while (!seen.includes(taskId)) {
        seen.push((await changes.next()).taskId);
    }
    return seen;
}

function report(servers: { agentId: string; port: number }[]) {
    computer.send({ servers, type: 'dev-servers' });
}

function answer(requestId: unknown, given: unknown) {
    computer.send({ answer: given, requestId, type: 'dev-server-stop-result' });
}

function stops() {
    return computer.frames.filter(({ type }) => type === 'dev-server-stop');
}
