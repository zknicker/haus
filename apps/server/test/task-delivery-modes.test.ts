import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { TaskDeliveryMode } from '@haus/api';
import { AgentDelivery } from '../src/agent-delivery/delivery.ts';
import { readAgentDispatchConfig } from '../src/agent-delivery/dispatch-config.ts';
import { startFrame } from '../src/agent-delivery/drain-selection.ts';
import { readDeliveryState } from '../src/agent-delivery/store.ts';
import { sendChatMessage } from '../src/chats/send-message.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import type { HausUser } from '../src/users/haus-user.ts';
import { agentCreationFixture } from './agent-creation.fixture.ts';
import { RecordingRunner } from './recording-runner.ts';

const fixture = agentCreationFixture();
let connection: HausConnection;
let orbit: { token: string };
let peer: { token: string };

beforeAll(async () => {
    connection = await connectHausDatabase(fixture.harness.databaseUrl);
    orbit = await fixture.mintRunner('run_delivery_modes_orbit');
    peer = await fixture.mintRunner('run_delivery_modes_peer', fixture.peerAgentId);
});

afterAll(async () => {
    await connection?.close();
});

test('a person’s message reaches the Task agent, addressed, with its delivery mode', async () => {
    const task = await startCrew(orbit, 'Draft the release notes.');
    for (const delivery of ['steer', 'interrupt', 'queue'] as const) {
        await post(task.chatId, `A ${delivery} message.`, delivery, liveDelivery(task).delivery);
    }
    expect(
        await fixture.harness.sql`
            select delivery, addressed_reason from agent_inbox
            where agent_id = ${task.agentId} and source = 'human' order by created_at
        `
    ).toEqual([
        { addressed_reason: 'task_chat', delivery: 'steer' },
        { addressed_reason: 'task_chat', delivery: 'interrupt' },
        { addressed_reason: 'task_chat', delivery: 'queue' },
    ]);
});

test('a busy Task hears steer at its next boundary, never queue', async () => {
    const task = await startCrew(orbit, 'Profile the nightly export.');
    const { delivery, runner } = liveDelivery(task);
    await delivery.dispatchAgent(task.agentId, fixture.serverId);
    const runId = runner.starts()[0]?.runId ?? '';
    await delivery.onAck({ agentId: task.agentId, runId });

    await post(task.chatId, 'Only after this turn.', 'queue', delivery);
    await delivery.dispatchAgent(task.agentId, fixture.serverId);
    expect(runner.framesOfType('notice')).toEqual([]);

    await post(task.chatId, 'Check the index too.', 'steer', delivery);
    await delivery.dispatchAgent(task.agentId, fixture.serverId);
    const [notice] = runner.framesOfType('notice');
    const noticed = notice?.inbox.map((item) => item.content) ?? [];
    expect(noticed).toContain('Check the index too.');
    expect(noticed).not.toContain('Only after this turn.');

    const taskRunner = await fixture.mintRunner(runId, task.agentId, task.chatId, false);
    const pulled = await fetch(new URL('/api/agent/events', fixture.harness.url), {
        headers: { authorization: `Bearer ${taskRunner.token}` },
    });
    const { messages } = (await pulled.json()) as {
        messages: Array<{ message: { content: string } }>;
    };
    const pulledContent = messages.map((row) => row.message.content);
    expect(pulledContent).toContain('Check the index too.');
    expect(pulledContent).not.toContain('Only after this turn.');
});

test('interrupt aborts the live turn and runs again, the interrupting message first', async () => {
    const task = await startCrew(orbit, 'Rotate the signing key.');
    const { delivery, runner } = liveDelivery(task);
    await delivery.dispatchAgent(task.agentId, fixture.serverId);
    const first = runner.starts()[0];
    await delivery.onAck({ agentId: task.agentId, runId: first?.runId ?? '' });

    const sent = await post(task.chatId, 'Stop: use the new vault.', 'interrupt', delivery);
    expect(sent.interrupts).toEqual([{ agentId: task.agentId, serverId: fixture.serverId }]);
    await delivery.interrupt({ agentId: task.agentId, serverId: fixture.serverId });

    expect(runner.framesOfType('stop')).toMatchObject([{ runId: first?.runId, type: 'stop' }]);
    const second = runner.starts()[1];
    expect(second?.runId).not.toBe(first?.runId);
    expect(second?.inbox.map((item) => item.content)).toEqual([
        'Stop: use the new vault.',
        'Rotate the signing key.',
    ]);
    expect((await readDeliveryState(connection.db, task.agentId))?.activeRunId).toBe(
        second?.runId ?? ''
    );
});

test('an interrupting message drains ahead of older messages that fill the budget, on resend too', async () => {
    const task = await startCrew(orbit, 'Audit the vault.');
    const { delivery, runner } = liveDelivery(task);
    await delivery.dispatchAgent(task.agentId, fixture.serverId);
    const first = runner.starts()[0];
    await delivery.onAck({ agentId: task.agentId, runId: first?.runId ?? '' });
    for (const index of [1, 2, 3]) {
        await post(task.chatId, `${index}${'x'.repeat(9000)}`, 'steer', delivery);
    }
    const sent = await post(task.chatId, 'Stop: wrong vault.', 'interrupt', delivery);
    await delivery.interrupt({ agentId: task.agentId, serverId: fixture.serverId });

    const second = runner.starts()[1];
    expect(second?.drainItemIds).toContain(sent.receipt.message.id);
    expect(second?.inbox[0]?.content).toBe('Stop: wrong vault.');
    const state = await readDeliveryState(connection.db, task.agentId);
    const config = await readAgentDispatchConfig(connection.db, task.agentId);
    if (!(state && config)) {
        throw new Error('The Task has no delivery state.');
    }
    const resent = (await startFrame(connection.db, state, config)) as typeof second;
    expect(resent?.drainItemIds).toEqual(second?.drainItemIds ?? []);
    expect(resent?.inbox[0]?.content).toBe('Stop: wrong vault.');
});

test('task send from its Captain brings back an archived Task', async () => {
    const task = await startCrew(orbit, 'Audit the copy.');
    await call(orbit, '/api/agent/tasks/archive', { task: task.shortId });
    const sent = await call(orbit, '/api/agent/tasks/send', {
        body: 'One more page to audit.',
        delivery: 'queue',
        task: task.shortId,
    });
    expect(sent).toMatchObject({ body: { task: { archivedAt: null } }, status: 200 });
    expect(
        await fixture.harness.sql`
            select delivery from agent_inbox
            where agent_id = ${task.agentId} and content = 'One more page to audit.'
        `
    ).toEqual([{ delivery: 'queue' }]);
});

test('only a Task’s own Captain messages it; another Captain and a crew sibling are refused', async () => {
    const own = await startCrew(orbit, 'Fix the build.');
    const sibling = await startCrew(orbit, 'Fix the lint.');
    const asSibling = await fixture.mintRunner(
        'run_delivery_modes_sibling',
        sibling.agentId,
        sibling.chatId,
        false
    );
    const refused = { body: { code: 'TASK_SEND_NOT_CAPTAIN' }, status: 403 };
    expect(
        await call(asSibling, '/api/agent/tasks/send', { body: 'Hi.', task: own.shortId })
    ).toMatchObject(refused);
    expect(
        await call(peer, '/api/agent/tasks/send', { body: 'Hi.', task: own.shortId })
    ).toMatchObject(refused);
    expect(
        await call(orbit, '/api/agent/tasks/send', { body: 'Hi.', task: own.shortId })
    ).toMatchObject({ status: 200 });
});

test('a Captain messages a Task a person started under it, and no other Captain does', async () => {
    const { task } = await fixture.owner.trpc.task.start.mutate({
        captainId: fixture.orbitAgentId,
        computerId: fixture.computerId,
        model: 'gpt-5.6-sol',
        projectId: fixture.channelId,
        prompt: 'Fix the importer',
        requestId: 'req-captain-sends',
        serverId: fixture.serverId,
    });
    const send = (runner: { token: string }) =>
        call(runner, '/api/agent/tasks/send', { body: 'Keep the old ids.', task: task.shortId });
    expect(await send(orbit)).toMatchObject({ status: 200 });
    expect(await send(peer)).toMatchObject({
        body: {
            code: 'TASK_SEND_NOT_CAPTAIN',
            message: expect.stringContaining("Only this Task's Captain"),
        },
        status: 403,
    });
    expect(
        await fixture.harness.sql`
            select content from agent_inbox where agent_id = ${task.agentId} order by created_at
        `
    ).toEqual([{ content: 'Fix the importer' }, { content: 'Keep the old ids.' }]);

    const alone = await fixture.owner.trpc.task.start.mutate({
        computerId: fixture.computerId,
        model: 'gpt-5.6-sol',
        projectId: fixture.channelId,
        prompt: 'Fix the exporter',
        requestId: 'req-no-captain',
        serverId: fixture.serverId,
    });
    expect(
        await call(orbit, '/api/agent/tasks/send', { body: 'Hi.', task: alone.task.shortId })
    ).toMatchObject({
        body: { message: expect.stringContaining('This Task has no Captain') },
        status: 403,
    });
});

test('a Task’s own message can @mention the Captain it was started under', async () => {
    const { task } = await fixture.owner.trpc.task.start.mutate({
        captainId: fixture.orbitAgentId,
        computerId: fixture.computerId,
        model: 'gpt-5.6-sol',
        projectId: fixture.channelId,
        prompt: 'Fix the scheduler',
        requestId: 'req-task-mentions',
        serverId: fixture.serverId,
    });
    const asTask = await fixture.mintRunner(
        'run_delivery_modes_mention',
        task.agentId ?? '',
        task.chatId ?? '',
        false
    );
    const target = `task:${task.shortId}`;
    const send = { content: '@orbit is the old schedule still used?', nonce: 'mention', target };
    const first = await call(asTask, '/api/agent/messages/send', send);
    const sent =
        first.body.state === 'held'
            ? await call(asTask, '/api/agent/messages/send', {
                  nonce: 'mention-again',
                  sendDraft: true,
                  target,
              })
            : first;
    expect(sent.status).toBe(200);
    expect(
        await fixture.harness.sql`
            select content, mentioned from agent_inbox
            where agent_id = ${fixture.orbitAgentId} and chat_id = ${task.chatId}
        `
    ).toEqual([
        { content: expect.stringContaining('is the old schedule still used?'), mentioned: true },
    ]);
});

async function startCrew(runner: { token: string }, brief: string) {
    const reply = await call(runner, '/api/agent/tasks/start', {
        brief,
        machine: fixture.computerId,
    });
    const shortId = (reply.body.task as { shortId: string }).shortId;
    const task = await fixture.owner.trpc.task.get.query({ serverId: fixture.serverId, shortId });
    return { agentId: task.agentId ?? '', chatId: task.chatId ?? '', id: task.id, shortId };
}

function liveDelivery(task: { agentId: string }) {
    const runner = new RecordingRunner();
    runner.attach(task.agentId);
    const transport = { isOnline: () => true, send: () => true };
    return { delivery: new AgentDelivery(connection.db, transport, undefined, runner), runner };
}

async function post(
    chatId: string,
    content: string,
    delivery: TaskDeliveryMode,
    agentDelivery: AgentDelivery
) {
    return await sendChatMessage(
        connection.db,
        { id: fixture.ownerUserId } as HausUser,
        {
            attachmentIds: [],
            chatId,
            content,
            delivery,
            nonce: createOpaqueId('non'),
            serverId: fixture.serverId,
        },
        agentDelivery
    );
}

async function call(runner: { token: string }, path: string, body: unknown) {
    const response = await fetch(new URL(path, fixture.harness.url), {
        body: JSON.stringify(body),
        headers: { authorization: `Bearer ${runner.token}`, 'content-type': 'application/json' },
        method: 'POST',
    });
    return {
        body: (await response.json()) as Record<string, unknown> & { code?: string },
        status: response.status,
    };
}
