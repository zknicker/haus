import { afterAll, beforeAll, expect, test } from 'bun:test';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { taskTurnSettledTopic } from '../src/realtime/topics.ts';
import { readRunnerSessionPolicy } from '../src/server-agents/agent-session-policy.ts';
import { agentCreationFixture } from './agent-creation.fixture.ts';
import { crewTasks } from './crew-task.fixture.ts';
import { captureTopic } from './realtime-capture.ts';
import { taskTurns } from './task-turn.fixture.ts';

const fixture = agentCreationFixture();
let orbit: { token: string };
const { startCrew } = crewTasks(fixture, () => orbit);
let connection: HausConnection;
const reason = 'Could not clone haus/web: the Haus GitHub App needs access to haus/web.';

beforeAll(async () => {
    connection = await connectHausDatabase(fixture.harness.databaseUrl);
    orbit = await fixture.mintRunner('run_task_checkout_retry');
    await fixture.harness
        .sql`insert into repos (server_id, repository) values (${fixture.serverId}, 'haus/web')`;
});

afterAll(async () => {
    await connection?.close();
});

test('a starting repo that does not open pauses the Task at once, tells its person, and Retry keeps the repo', async () => {
    const task = await personTask();
    const settled = captureTopic(taskTurnSettledTopic);
    const turns = turnsOf(task);
    await refuse(turns);
    await settled.next();
    settled.stop();

    expect(settled.events).toMatchObject([{ outcome: 'failed', taskId: task.id }]);
    expect(await held(task)).toEqual({ last_failure_code: 'checkout-failed', paused: true });

    await retry(task, false);
    expect(await held(task)).toEqual({ last_failure_code: null, paused: false });
    expect(await repoOf(task)).toEqual({ name: 'haus/web', ref: 'release' });
    await expect(retry(task, false)).rejects.toMatchObject({ data: { code: 'BAD_REQUEST' } });
});

test('Start without repo begins the same Task with no repo', async () => {
    const task = await personTask();
    await refuse(turnsOf(task));
    await retry(task, true);

    expect(await repoOf(task)).toBeNull();
    expect(await held(task)).toEqual({ last_failure_code: null, paused: false });
});

test('a Captain hears at once why its Task did not begin', async () => {
    const crew = await startCrew('Fix the flaky upload.');
    await refuse(turnsOf(crew));
    const rows = await fixture.harness.sql`
        select content from agent_inbox
        where agent_id = ${fixture.orbitAgentId} and source = 'crew_finish'`;

    expect(rows.map((row) => JSON.parse(row.content))).toMatchObject([
        { ending: 'failed', reason, taskShortId: crew.shortId },
    ]);
});

async function personTask() {
    const { task } = await fixture.owner.trpc.task.start.mutate({
        computerId: fixture.computerId,
        model: 'gpt-5.6-sol',
        projectId: fixture.projectId,
        prompt: 'Speed up the nightly export.',
        ref: 'release',
        repo: 'haus/web',
        requestId: createOpaqueId('tsr'),
        serverId: fixture.serverId,
    });
    if (!task.agentId) {
        throw new Error('Expected a running Task.');
    }
    return { ...task, agentId: task.agentId };
}

function turnsOf(task: { agentId: string }) {
    return taskTurns(connection.db, {
        agentId: task.agentId,
        computerId: fixture.computerId,
        serverId: fixture.serverId,
    });
}

async function refuse(turns: ReturnType<typeof taskTurns>) {
    await turns.end(await turns.start(), {
        failureCode: 'checkout-failed',
        failureKind: 'checkout',
        failureReason: reason,
        outputProduced: false,
        status: 'failed',
        summary: 'The Agent turn did not complete.',
    });
}

function retry(task: { id: string }, withoutRepo: boolean) {
    return fixture.owner.trpc.task.retryCheckout.mutate({
        serverId: fixture.serverId,
        taskId: task.id,
        withoutRepo,
    });
}

async function held(task: { agentId: string }) {
    const [row] = await fixture.harness.sql`
        select last_failure_code, paused_at is not null as paused
        from agent_delivery where agent_id = ${task.agentId}`;
    return row;
}

async function repoOf(task: { agentId: string }) {
    const policy = await readRunnerSessionPolicy(connection.db, {
        agentId: task.agentId,
        serverId: fixture.serverId,
    });
    return policy.task?.repo;
}
