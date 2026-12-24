import { afterAll, beforeAll, expect, test } from 'bun:test';
import { publishAgentLifecycle } from '../src/agent-delivery/lifecycle.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { taskTurnSettledTopic } from '../src/realtime/topics.ts';
import { agentCreationFixture } from './agent-creation.fixture.ts';
import { type Crew, crewTasks } from './crew-task.fixture.ts';
import { captureTopic } from './realtime-capture.ts';
import { taskTurns } from './task-turn.fixture.ts';

const fixture = agentCreationFixture();
let orbit: { token: string };
const { post, startCrew } = crewTasks(fixture, () => orbit);
let connection: HausConnection;

beforeAll(async () => {
    connection = await connectHausDatabase(fixture.harness.databaseUrl);
    orbit = await fixture.mintRunner('run_task_turn_settled');
});

afterAll(async () => {
    await connection?.close();
});

test('a finished turn reaches the person who started the Task, and a silent or cut one does not', async () => {
    const task = await startTask('Speed up the nightly export');
    const settled = captureTopic(taskTurnSettledTopic);
    for (const outcome of ['completed', 'interrupted', 'stopped', 'failed'] as const) {
        publishAgentLifecycle(settledTurn(task, createOpaqueId('run'), outcome));
    }
    const runId = createOpaqueId('run');
    await post(task, runId, 'Halved the export time.');
    publishAgentLifecycle(settledTurn(task, runId, 'completed'));
    await settled.next();
    settled.stop();
    expect(settled.events).toEqual([
        {
            chatId: task.chatId,
            messageIds: [expect.any(String)],
            originMessageId: null,
            outcome: 'finished',
            runId,
            sequence: 2,
            serverId: fixture.serverId,
            starterUserId: fixture.ownerUserId,
            steererUserId: null,
            taskId: task.id,
        },
    ]);
    expect(settled.deliveries[0]?.audienceUserId).toBe(fixture.ownerUserId);
});

test('a failed turn that Haus retries tells no one until it stops retrying, then once', async () => {
    const task = await startTask('Rename the settings route');
    const turns = turnsOf(task);
    const settled = captureTopic(taskTurnSettledTopic);
    await turns.fail(await turns.start(), { failureKind: 'session-resume' });
    await turns.fail(await turns.start());
    await turns.fail(await turns.start());
    const last = await turns.start();
    await turns.fail(last);
    await turns.fail(await turns.start());

    const next = await startTask('Trim the bundle');
    const nextTurns = turnsOf(next);
    const marker = await nextTurns.start();
    await nextTurns.fail(marker, { outputProduced: true });
    await settled.next((event) => event.runId === marker);
    settled.stop();
    expect(settled.events.map((event) => [event.runId, event.outcome])).toEqual([
        [last, 'failed'],
        [marker, 'failed'],
    ]);
    expect(settled.events[0]).toMatchObject({
        messageIds: [],
        steererUserId: fixture.ownerUserId,
        taskId: task.id,
    });
});

test('a failed turn tells the person steering a Captain’s Task, and never the one a Captain steered', async () => {
    const crew = await startCrew('Fix the flaky upload.');
    const turns = turnsOf(crew);
    const settled = captureTopic(taskTurnSettledTopic);
    await turns.fail(await turns.start(), { outputProduced: true });
    expect(await failuresHeardByCaptain(crew)).toHaveLength(1);

    await fixture.owner.trpc.chat.send.mutate({
        chatId: crew.chatId,
        content: 'Try the smaller file instead.',
        nonce: createOpaqueId('non'),
        serverId: fixture.serverId,
    });
    const steered = await turns.start();
    await turns.fail(steered, { outputProduced: true });
    await settled.next();
    settled.stop();
    expect(settled.events).toMatchObject([
        {
            outcome: 'failed',
            runId: steered,
            starterUserId: null,
            steererUserId: fixture.ownerUserId,
        },
    ]);
    expect(settled.deliveries[0]?.audienceUserId).toBe(fixture.ownerUserId);
    expect(await failuresHeardByCaptain(crew)).toHaveLength(1);
});

function turnsOf(task: { agentId: string }) {
    return taskTurns(connection.db, {
        agentId: task.agentId,
        computerId: fixture.computerId,
        serverId: fixture.serverId,
    });
}

async function failuresHeardByCaptain(crew: Crew) {
    return await fixture.harness.sql`
        select id from agent_inbox
        where agent_id = ${fixture.orbitAgentId} and source = 'crew_finish'
            and dedupe_key like ${`crew-finish:${crew.id}:%`}
    `;
}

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
        shortId: task.shortId,
    } satisfies Crew;
}

function settledTurn(
    task: Crew,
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
