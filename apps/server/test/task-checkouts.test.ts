import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { ReportedCheckout } from '@haus/api';
import {
    connectComputer,
    type FrameClient,
    type InvocationHarness,
    startInvocationHarness,
} from './agent-invocations.fixture.ts';
import { createHausClient, type HausClient } from './haus-client.ts';
import { addMember } from './model-connection.fixture.ts';
import { createTestProject } from './project.fixture.ts';
import { collectStream } from './realtime-stream.ts';
import { seedTaskAgent } from './task-agent.fixture.ts';

const subject = 'user_task_checkouts_member';
let setup: InvocationHarness;
let computer: FrameClient;
let member: HausClient;
let outsider: HausClient;
let projectId: string;

beforeAll(async () => {
    setup = await startInvocationHarness({ slug: 'task-checkouts' });
    const { owner, serverId } = setup;
    projectId = (await createTestProject(owner, { name: 'open-door', serverId })).id;
    member = await addMember(setup.harness, setup, subject);
    outsider = createHausClient(
        setup.harness,
        await setup.harness.humans.mintSessionToken(`${subject}_outsider`)
    );
    computer = await connectComputer(setup.harness, setup.computerCredential);
});

afterAll(async () => {
    computer?.close();
    member?.close();
    outsider?.close();
    await setup?.close();
});

test('a Task shows the repo it started on until its Computer reports its own checkouts', async () => {
    const task = await startTask({ repo: 'acme/app' });
    const other = await startTask({ repo: null });
    expect(await list(task)).toEqual([{ branch: null, repo: 'acme/app' }]);
    expect(await list(other)).toEqual([]);

    await report(task, [
        { agentId: other.agentId, branch: 'main', repo: 'acme/theirs' },
        { agentId: task.agentId, branch: null, repo: 'acme/api' },
        { agentId: task.agentId, branch: 'haus/fix-it', repo: 'acme/app' },
    ]);
    expect(await list(task)).toEqual([
        { branch: 'haus/fix-it', repo: 'acme/app' },
        { branch: null, repo: 'acme/api' },
    ]);
    expect(await list(other)).toEqual([{ branch: 'main', repo: 'acme/theirs' }]);

    await report(task, [{ agentId: task.agentId, branch: 'main', repo: 'acme/api' }]);
    expect(await list(task)).toEqual([{ branch: 'main', repo: 'acme/api' }]);
});

test('any Server member sees the checkouts and that they changed; a person outside sees neither', async () => {
    const task = await startTask({ repo: 'acme/app' });
    const theirs = collectStream(member.trpc.taskCheckout.onChanged, { serverId: setup.serverId });
    await theirs.started;
    await report(task, [{ agentId: task.agentId, branch: 'main', repo: 'acme/app' }]);

    await theirs.next(({ taskId }) => taskId === task.scope.taskId);
    expect((await member.trpc.taskCheckout.list.query(task.scope)).checkouts).toEqual([
        { branch: 'main', repo: 'acme/app' },
    ]);
    await expect(outsider.trpc.taskCheckout.list.query(task.scope)).rejects.toMatchObject({
        data: { code: 'FORBIDDEN' },
    });
    theirs.stop();
});

test('the last reading stays while the Computer is offline, until it reports again', async () => {
    const task = await startTask({ repo: 'acme/app' });
    const { agentId, scope } = task;
    await report(task, [{ agentId, branch: 'haus/fix-it', repo: 'acme/app' }]);
    const servers = collectStream(setup.owner.trpc.devServer.onChanged, {
        serverId: setup.serverId,
    });
    await servers.started;
    const isTask = ({ taskId }: { taskId: string }) => taskId === scope.taskId;
    computer.send({ servers: [{ agentId, port: 3000 }], type: 'dev-servers' });
    await servers.next(isTask);
    computer.close();
    await servers.next(isTask);
    servers.stop();
    expect(await list(task)).toEqual([{ branch: 'haus/fix-it', repo: 'acme/app' }]);

    computer = await connectComputer(setup.harness, setup.computerCredential);
    await report(task, []);
    expect(await list(task)).toEqual([{ branch: null, repo: 'acme/app' }]);
});

async function startTask(input: { repo: string | null }) {
    const { agentId, taskId } = await seedTaskAgent(setup.harness, {
        captainId: setup.agentId,
        computerId: setup.computerId,
        projectId,
        serverId: setup.serverId,
    });
    await setup.harness.sql`update tasks set repo = ${input.repo} where id = ${taskId}`;
    return { agentId, scope: { serverId: setup.serverId, taskId } };
}
type Started = Awaited<ReturnType<typeof startTask>>;

async function report({ scope }: Started, checkouts: ReportedCheckout[]) {
    const changes = collectStream(setup.owner.trpc.taskCheckout.onChanged, {
        serverId: setup.serverId,
    });
    await changes.started;
    computer.send({ checkouts, type: 'task-checkouts' });
    await changes.next(({ taskId }) => taskId === scope.taskId);
    changes.stop();
}

async function list({ scope }: Started) {
    return (await setup.owner.trpc.taskCheckout.list.query(scope)).checkouts;
}
