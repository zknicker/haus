import { afterAll, beforeAll, expect, test } from 'bun:test';
import {
    connectComputer,
    type FrameClient,
    type InvocationHarness,
    invocationRequest,
    startInvocationHarness,
} from './agent-invocations.fixture.ts';
import {
    connectRunner,
    frameOfType,
    type RunnerClient,
    testRunnerToken,
} from './runner.fixture.ts';
import { seedTaskAgent } from './task-agent.fixture.ts';

let setup: InvocationHarness;
let runner: RunnerClient;
let computer: FrameClient;

beforeAll(async () => {
    setup = await startInvocationHarness({ slug: 'repo-checkout-gate' });
    await setup.harness.sql`
        update computers set reported_inventory = reported_inventory || '{"name":"Studio"}'::jsonb
        where id = ${setup.computerId}
    `;
    runner = connectRunner(setup.harness, testRunnerToken);
    await runner.next(frameOfType('runner-hello-accepted'));
    computer = await connectComputer(setup.harness, setup.computerCredential);
});

afterAll(async () => {
    runner?.close();
    computer?.close();
    await setup?.close();
});

test("a checkout of a repo off the Server's list is refused before it reaches the Computer", async () => {
    checkout('run_none', 'toolu_none', 'Zed/Unknown');

    const answer = await runner.next(
        frameOfType('invocation-result', { toolCallId: 'toolu_none' })
    );

    expect(answer).toMatchObject({ outcome: 'failed' });
    expect((answer.output as { text: string }).text).toBe(
        "zed/unknown is not one of this Server's repos, so `haus repo checkout` can't make a worktree of it. `haus repo list` names them; an Owner or Admin adds a repo under Haus → GitHub."
    );
    expect(computer.frames.filter((frame) => frame.runId === 'run_none')).toEqual([]);
    expect(
        await setup.harness.sql`
            select state, outcome from agent_invocations where run_id = 'run_none'`
    ).toEqual([{ outcome: 'failed', state: 'finished' }]);
});

test('a checkout reaches the Computer with the folder the Server knows', async () => {
    await addRepo('haus/haus');
    await setup.harness.sql`
        insert into repo_folders (server_id, computer_id, repository, path, added_by_user_id)
        values (${setup.serverId}, ${setup.computerId}, 'haus/haus', '/Users/ada/src/haus', null)`;
    checkout('run_folder', 'toolu_folder', 'Haus/Haus');

    const invoke = await computer.next(frameOfType('invoke', { runId: 'run_folder' }));

    expect(invoke.operation).toEqual({
        kind: 'repo-checkout',
        ref: 'main',
        repository: 'haus/haus',
        session: { kind: 'captain' },
        source: { kind: 'folder', path: '/Users/ada/src/haus' },
    });
});

test("a Task's checkout carries its short id and title, so its branch is haus/<short-id>-<slug>", async () => {
    await addRepo('haus/haus');
    const [project] = await setup.harness.sql<{ id: string }[]>`
        select id from projects where server_id = ${setup.serverId} limit 1`;
    const task = await seedTaskAgent(setup.harness, {
        captainId: setup.agentId,
        computerId: setup.computerId,
        projectId: project?.id ?? '',
        serverId: setup.serverId,
    });
    await setup.harness.sql`update tasks set repo = 'haus/haus' where id = ${task.taskId}`;
    checkout('run_task', 'toolu_task', 'haus/haus', task.agentId);

    const invoke = await computer.next(frameOfType('invoke', { runId: 'run_task' }));

    expect(invoke.operation).toMatchObject({
        session: { kind: 'task', shortId: task.shortId, title: 'Seeded Task' },
    });
    expect(invoke.startRepo).toBe('haus/haus');

    runner.send(invocationRequest(setup.agentId, 'run_captain', 'toolu_captain'));
    const captains = await computer.next(frameOfType('invoke', { runId: 'run_captain' }));
    expect(captains.startRepo).toBeNull();
});

test('with no folder the Computer clones into its Repos folder, and the clone it reports becomes its Haus clone', async () => {
    await addRepo('acme/app');
    checkout('run_clone', 'toolu_clone', 'acme/app');
    const first = await computer.next(frameOfType('invoke', { runId: 'run_clone' }));
    expect(first.operation).toMatchObject({ source: { kind: 'clone', reposFolder: null } });

    await setup.harness
        .sql`update computers set repos_folder = '/Volumes/code' where id = ${setup.computerId}`;
    checkout('run_chosen', 'toolu_chosen', 'acme/app');
    const chosen = await computer.next(frameOfType('invoke', { runId: 'run_chosen' }));
    expect(chosen.operation).toMatchObject({
        source: { kind: 'clone', reposFolder: '/Volumes/code' },
    });

    const clone = {
        path: '/Users/ada/.haus/computer/servers/srv/repos/acme/app',
        repository: 'acme/app',
    };
    for (const invoke of [first, chosen]) {
        computer.send({
            invocationId: invoke.invocationId,
            outcome: 'completed',
            output: { kind: 'text', text: 'Made the worktree.' },
            repoClone: clone,
            truncated: false,
            type: 'invoke-result',
        });
    }
    await runner.next(frameOfType('invocation-result', { toolCallId: 'toolu_chosen' }));

    expect(
        await setup.harness.sql`
            select path, added_by_user_id from repo_folders
            where computer_id = ${setup.computerId} and repository = 'acme/app'`
    ).toEqual([{ added_by_user_id: null, path: clone.path }]);
    expect(
        await setup.owner.trpc.computer.repos.query({
            computerId: setup.computerId,
            serverId: setup.serverId,
        })
    ).toMatchObject({
        folders: expect.arrayContaining([
            {
                ...clone,
                addedAt: expect.any(String),
                computerId: setup.computerId,
                kind: 'haus-clone',
            },
        ]),
    });
    checkout('run_again', 'toolu_again', 'acme/app');
    const again = await computer.next(frameOfType('invoke', { runId: 'run_again' }));
    expect(again.operation).toMatchObject({ source: { kind: 'folder', path: clone.path } });
});

test('a replayed clone result after Remove clone, or a clone claimed by a folder checkout, records nothing', async () => {
    await addRepo('acme/replay');
    checkout('run_replay', 'toolu_replay', 'acme/replay');
    const invoke = await computer.next(frameOfType('invoke', { runId: 'run_replay' }));
    const result = {
        invocationId: invoke.invocationId,
        outcome: 'completed',
        output: { kind: 'text', text: 'Made the worktree.' },
        repoClone: { path: '/Users/ada/code/acme/replay', repository: 'acme/replay' },
        truncated: false,
        type: 'invoke-result',
    };
    computer.send(result);
    await runner.next(frameOfType('invocation-result', { toolCallId: 'toolu_replay' }));
    await setup.harness.sql`
        delete from repo_folders where computer_id = ${setup.computerId} and repository = 'acme/replay'`;

    computer.send(result);
    await computer.next(() => acksOf(invoke.invocationId) === 2);

    checkout('run_claimed', 'toolu_claimed', 'haus/haus');
    const claimed = await computer.next(frameOfType('invoke', { runId: 'run_claimed' }));
    computer.send({
        ...result,
        invocationId: claimed.invocationId,
        repoClone: { path: '/Users/ada/code/acme/replay', repository: 'acme/replay' },
    });
    await runner.next(frameOfType('invocation-result', { toolCallId: 'toolu_claimed' }));

    expect(
        await setup.harness.sql`
            select path from repo_folders
            where computer_id = ${setup.computerId} and repository = 'acme/replay'`
    ).toEqual([]);
});

function acksOf(invocationId: unknown) {
    return computer.frames.filter(
        (frame) => frame.type === 'invoke-result-ack' && frame.invocationId === invocationId
    ).length;
}

function checkout(runId: string, toolCallId: string, repository: string, agentId = setup.agentId) {
    runner.send({
        agentId,
        operation: {
            kind: 'repo-checkout',
            ref: runId === 'run_folder' ? 'main' : null,
            repository,
        },
        runId,
        seq: 0,
        sessionGeneration: 1,
        toolCallId,
        type: 'invocation-request',
    });
}

async function addRepo(repository: string) {
    await setup.harness.sql`
        insert into repos (server_id, repository) values (${setup.serverId}, ${repository})
        on conflict do nothing`;
}
