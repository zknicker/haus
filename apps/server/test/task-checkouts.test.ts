import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { ReportedCheckout } from '@haus/api';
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

const subject = 'user_task_checkouts_member';
let setup: InvocationHarness;
let computer: FrameClient;
let member: HausClient;
let openProjectId: string;
let closedProjectId: string;

beforeAll(async () => {
    setup = await startInvocationHarness({ slug: 'task-checkouts' });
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

test('a person who cannot open the Task sees neither its checkouts nor that they changed', async () => {
    const closed = await startTask({ projectId: closedProjectId, repo: 'acme/app' });
    const open = await startTask({ repo: 'acme/app' });
    const theirs = collectStream(member.trpc.taskCheckout.onChanged, { serverId: setup.serverId });
    await theirs.started;
    await report(
        open,
        [closed, open].map(({ agentId }) => ({ agentId, branch: 'main', repo: 'acme/app' }))
    );

    await theirs.next(({ taskId }) => taskId === open.scope.taskId);
    expect(theirs.events.map(({ taskId }) => taskId)).not.toContain(closed.scope.taskId);
    expect((await member.trpc.taskCheckout.list.query(open.scope)).checkouts).toEqual([
        { branch: 'main', repo: 'acme/app' },
    ]);
    await expect(member.trpc.taskCheckout.list.query(closed.scope)).rejects.toMatchObject({
        data: { code: 'FORBIDDEN' },
        message: 'You are not a participant in this Chat.',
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

async function startTask(input: { projectId?: string; repo: string | null }) {
    const { agentId, taskId } = await seedTaskAgent(setup.harness, {
        captainId: setup.agentId,
        computerId: setup.computerId,
        projectId: input.projectId ?? openProjectId,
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
