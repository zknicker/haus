import { afterAll, beforeAll, expect, test } from 'bun:test';
import { publishAgentLifecycle } from '../src/agent-delivery/lifecycle.ts';
import { memoryTidySource } from '../src/memory-tidy/memory-tidy-queue.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { taskTurnSettledTopic } from '../src/realtime/topics.ts';
import { prepareTaskTurnSettledEvent } from '../src/tasks/task-turn-settled.ts';
import { agentCreationFixture } from './agent-creation.fixture.ts';
import { crewTasks } from './crew-task.fixture.ts';
import { captureTopic } from './realtime-capture.ts';

type StartedTask = Awaited<ReturnType<typeof startTask>>;

const fixture = agentCreationFixture();
const { post } = crewTasks(fixture, () => ({ token: '' }));
let connection: HausConnection;

beforeAll(async () => {
    connection = await connectHausDatabase(fixture.harness.databaseUrl);
});

afterAll(async () => {
    await connection?.close();
});

test('a finished turn reaches the person who started the Task, naming what it posted', async () => {
    const task = await startTask('Speed up the nightly export');
    const runId = createOpaqueId('run');
    await post(task, runId, 'Halved the export time.');
    const settled = captureTopic(taskTurnSettledTopic);
    publishAgentLifecycle(settledTurn(task, runId, 'completed'));
    const event = await settled.next();
    settled.stop();
    expect(event).toEqual({
        chatId: task.chatId,
        messageIds: [expect.any(String)],
        originMessageId: null,
        outcome: 'finished',
        runId,
        sequence: 2,
        serverId: fixture.serverId,
        starterUserId: fixture.ownerUserId,
        taskId: task.id,
    });
    expect(settled.deliveries[0]?.audienceUserId).toBe(fixture.ownerUserId);
});

test('a failed turn counts without a message; a silent, stopped or interrupted one does not', async () => {
    const task = await startTask('Rename the settings route');
    expect((await prepare(task, await recordTurn(task), 'failed'))?.delivery.event).toMatchObject({
        messageIds: [],
        outcome: 'failed',
        sequence: 0,
    });
    for (const outcome of ['completed', 'interrupted', 'stopped'] as const) {
        expect(await prepare(task, createOpaqueId('run'), outcome)).toBeNull();
    }
});

test('retries of the same failed work stay silent, and new work that fails does not', async () => {
    const task = await startTask('Trim the bundle');
    const first = await recordTurn(task, { workId: 'work-one' });
    expect(await prepare(task, first, 'failed')).not.toBeNull();
    const retry = await recordTurn(task, { workId: 'work-one' });
    expect(await prepare(task, retry, 'failed')).toBeNull();
    const next = await recordTurn(task, { workId: 'work-two' });
    expect(await prepare(task, next, 'failed')).not.toBeNull();
});

test('a new message that fails is reported even when older failed work rides along', async () => {
    const task = await startTask('Fix the flaky upload');
    const first = await recordTurn(task, { workId: 'work-old' });
    expect(await prepare(task, first, 'failed')).not.toBeNull();
    await fixture.owner.trpc.chat.send.mutate({
        chatId: task.chatId,
        content: 'Try the smaller file instead.',
        nonce: createOpaqueId('non'),
        serverId: fixture.serverId,
    });
    const together = await recordTurn(task, { workId: 'work-old' });
    expect(await prepare(task, together, 'failed')).not.toBeNull();
    const retry = await recordTurn(task, { workId: 'work-old' });
    expect(await prepare(task, retry, 'failed')).toBeNull();
});

test('a turn Haus restarts in a new session, and a memory tidy, never report a failure', async () => {
    const task = await startTask('Update the changelog');
    const lost = await recordTurn(task, { failureKind: 'session-resume', workId: 'work-lost' });
    expect(await prepare(task, lost, 'failed')).toBeNull();
    const replay = await recordTurn(task, { workId: 'work-lost' });
    expect(await prepare(task, replay, 'failed')).not.toBeNull();
    const tidy = await recordTurn(task, { source: memoryTidySource });
    expect(await prepare(task, tidy, 'failed')).toBeNull();
});

test('a Task with an origin Message, or one an Agent started, reports no turn', async () => {
    const task = await startTask('Look into the login report');
    const runId = await recordTurn(task);
    expect(await prepare({ ...task, originMessageId: 'msg_origin' }, runId, 'failed')).toBeNull();
    expect(await prepare({ ...task, starterUserId: null }, runId, 'failed')).toBeNull();
});

async function startTask(prompt: string) {
    const { task } = await fixture.owner.trpc.task.start.mutate({
        computerId: fixture.computerId,
        model: 'gpt-5.6-sol',
        projectId: fixture.channelId,
        prompt,
        requestId: createOpaqueId('req'),
        serverId: fixture.serverId,
    });
    return {
        agentId: task.agentId ?? '',
        chatId: task.chatId ?? '',
        id: task.id,
        originMessageId: null as string | null,
        shortId: task.shortId,
        starterUserId: fixture.ownerUserId as string | null,
    };
}

function settledTurn(
    task: StartedTask,
    runId: string,
    outcome: 'completed' | 'failed' | 'interrupted' | 'stopped'
) {
    return {
        agentId: task.agentId,
        chatId: task.chatId,
        outcome,
        phase: 'settled',
        runId,
        serverId: fixture.serverId,
    } as const;
}

async function prepare(
    task: StartedTask,
    runId: string,
    outcome: Parameters<typeof settledTurn>[2]
) {
    return await prepareTaskTurnSettledEvent(connection.db, task, {
        ...settledTurn(task, runId, outcome),
        emittedAt: new Date().toISOString(),
    });
}

async function recordTurn(
    task: StartedTask,
    turn: { failureKind?: string; source?: string; workId?: string } = {}
) {
    const runId = createOpaqueId('run');
    const workId = turn.workId ?? createOpaqueId('non');
    const source = turn.source ?? 'human';
    await fixture.harness.sql`
        insert into agent_run_triggers (server_id, agent_id, run_id, chat_id, source, work_id)
        values (${fixture.serverId}, ${task.agentId}, ${runId},
            ${source === memoryTidySource ? null : task.chatId}, ${source}, ${workId})
    `;
    await fixture.harness.sql`
        insert into agent_turns (id, server_id, agent_id, computer_id, run_id, status, summary,
            failure_kind, started_at, ended_at)
        values (${createOpaqueId('atn')}, ${fixture.serverId}, ${task.agentId},
            ${fixture.computerId}, ${runId}, 'failed', 'Failed.', ${turn.failureKind ?? 'unknown'},
            now(), now())
    `;
    return runId;
}
