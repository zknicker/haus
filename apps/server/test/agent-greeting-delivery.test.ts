import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { AgentTurnSummary } from '@haus/api';
import { and, eq } from 'drizzle-orm';
import type { AgentDelivery } from '../src/agent-delivery/delivery.ts';
import { enqueueAgentGreeting, greetingDedupeKey } from '../src/agent-delivery/greeting.ts';
import { enqueueRenameAnnouncement } from '../src/agent-delivery/rename-announcement.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import {
    agentDeliveryTable,
    agentInboxTable,
    chatsTable,
    chatMessagesTable,
} from '../src/postgres/schema.ts';
import { testAgentHome } from './agent-home.ts';
import { deliverHuman, offlineDelivery, type Seed, seedAgent } from './agent-inbox-harness.ts';
import { startMigratedDatabase, type TestDatabase } from './postgres-cluster.ts';

let cluster: TestDatabase;
let connection: HausConnection;

beforeAll(async () => {
    cluster = await startMigratedDatabase();
    connection = await connectHausDatabase(cluster.databaseUrl);
});

afterAll(async () => {
    await connection?.close();
    await cluster?.stop();
});

test("the creation wake and the creator's @mention coalesce into one greeting turn", async () => {
    const seed = await seedAgent(connection.db);
    const allChannelId = await greet(seed);
    const { delivery, runner, wake } = offlineDelivery(connection.db, seed);
    const mentionId = await deliverHuman(connection.db, delivery, seed, {
        addressedReason: 'mention',
        chatId: seed.channelId,
        content: '@scout is here to own the delivery checks.',
        mentioned: true,
    });

    const start = await wake();

    expect(runner.starts()).toHaveLength(1);
    expect(start).toMatchObject({ chatId: seed.channelId, greets: true });
    expect(start?.drainItemIds).toEqual([mentionId]);
    expect(start?.inbox.map((item) => item.id)).toEqual([mentionId]);
    expect(start?.inbox.some((item) => item.chatId === allChannelId)).toBe(false);

    await settle(delivery, seed, start?.runId ?? '');

    expect(runner.starts()).toHaveLength(1);
    expect(await greetingState(seed)).toBe('seen');
});

test('a mention landing during the greeting turn reaches it as a notice, never a second greeting', async () => {
    const seed = await seedAgent(connection.db);
    const allChannelId = await greet(seed);
    const { delivery, runner, wake } = offlineDelivery(connection.db, seed);

    const start = await wake();
    expect(start).toMatchObject({
        chatId: allChannelId,
        drainItemIds: [],
        greets: true,
        inbox: [],
        inboxDelivery: 'notice',
    });
    await delivery.onAck({ agentId: seed.agentId, runId: start?.runId ?? '' });

    const mentionId = await deliverHuman(connection.db, delivery, seed, {
        addressedReason: 'mention',
        chatId: seed.channelId,
        mentioned: true,
    });
    const [notice] = runner.framesOfType('notice');
    expect(notice?.runId).toBe(start?.runId ?? '');
    expect(notice?.inbox.map((item) => item.id)).toEqual([mentionId]);

    await settle(delivery, seed, start?.runId ?? '');

    expect(runner.starts().filter((frame) => frame.greets)).toHaveLength(1);
    expect(await greetingState(seed)).toBe('seen');
});

test('the greeting is claimed once per Agent and survives a resend and a failed turn', async () => {
    const seed = await seedAgent(connection.db);
    await greet(seed);
    await greet(seed);
    expect(await greetingRows(seed)).toHaveLength(1);
    const { delivery, runner, wake } = offlineDelivery(connection.db, seed);

    const first = await wake();
    await delivery.sweep();
    const resent = runner.starts();
    expect(resent).toHaveLength(2);
    expect(resent[1]).toMatchObject({ greets: true, runId: first?.runId ?? '' });

    await delivery.onAck({ agentId: seed.agentId, runId: first?.runId ?? '' });
    await delivery.onTurnSettled(seed.computerId, summary(seed, first?.runId ?? '', 'failed'));
    expect(await greetingState(seed)).toBe('queued');

    await connection.db
        .update(agentDeliveryTable)
        .set({ retryAfter: null })
        .where(eq(agentDeliveryTable.agentId, seed.agentId));
    await delivery.dispatchAgent(seed.agentId, seed.serverId);
    const retry = runner.starts().at(-1);
    expect(retry?.runId).not.toBe(first?.runId);
    expect(retry?.greets).toBe(true);
    await settle(delivery, seed, retry?.runId ?? '');

    await greet(seed);
    expect(await greetingRows(seed)).toHaveLength(1);
    expect(await greetingState(seed)).toBe('seen');
});

test('a sub-agent wake is never held behind a waiting greeting, which rides the next run', async () => {
    const seed = await seedAgent(connection.db);
    const allChannelId = await greet(seed);
    const { delivery, runner, wake } = offlineDelivery(connection.db, seed);
    const wakeRow = { agentId: seed.agentId, chatId: null, content: '', serverId: seed.serverId };
    await connection.db.transaction(async (tx) => {
        const dedupeKey = `subagent:${seed.agentId}:wake_1`;
        await delivery.enqueue(tx, { ...wakeRow, dedupeKey, source: 'subagent' });
    });

    const first = await wake();
    expect(first?.subagentWake).toBeDefined();
    expect(first?.greets).toBeUndefined();
    await settle(delivery, seed, first?.runId ?? '');
    const next = runner.starts().at(-1);
    expect(next).toMatchObject({ chatId: allChannelId, greets: true });
});

test('a greeting a stopped run already posted is spent; one it never posted rides the next run', async () => {
    const seed = await seedAgent(connection.db);
    const allChannelId = await greet(seed);
    const { delivery, runner, wake } = offlineDelivery(connection.db, seed);

    const first = await wake();
    await delivery.onAck({ agentId: seed.agentId, runId: first?.runId ?? '' });
    await delivery.stop({ agentId: seed.agentId, serverId: seed.serverId });
    expect(await greetingState(seed)).toBe('queued');
    await delivery.start({ agentId: seed.agentId, serverId: seed.serverId });
    const second = runner.starts().at(-1);
    expect(second?.runId).not.toBe(first?.runId);
    expect(second?.greets).toBe(true);

    await delivery.onAck({ agentId: seed.agentId, runId: second?.runId ?? '' });
    await postAsAgent(seed, allChannelId, second?.runId ?? '');
    await delivery.stop({ agentId: seed.agentId, serverId: seed.serverId });
    await deliverHuman(connection.db, delivery, seed, {
        addressedReason: 'mention',
        chatId: seed.channelId,
        mentioned: true,
    });
    await delivery.start({ agentId: seed.agentId, serverId: seed.serverId });

    const third = runner.starts().at(-1);
    expect(third?.runId).not.toBe(second?.runId);
    expect(third?.greets).toBeUndefined();
    expect(await greetingState(seed)).toBe('seen');
});

test('a replayed run whose introduction is already posted resends without the greeting', async () => {
    const seed = await seedAgent(connection.db);
    const allChannelId = await greet(seed);
    const { delivery, runner, wake } = offlineDelivery(connection.db, seed);
    const mentionId = await deliverHuman(connection.db, delivery, seed, {
        addressedReason: 'mention',
        chatId: seed.channelId,
        mentioned: true,
    });
    const first = await wake();
    expect(first?.greets).toBe(true);

    await delivery.onAck({ agentId: seed.agentId, runId: first?.runId ?? '' });
    await postAsAgent(seed, allChannelId, first?.runId ?? '');
    await delivery.dispatchAgent(seed.agentId, seed.serverId, { resendActive: true });

    const replay = runner.starts().at(-1);
    expect(replay?.runId).toBe(first?.runId);
    expect(replay?.greets).toBeUndefined();
    expect(replay?.drainItemIds).toEqual([mentionId]);
    expect(await greetingState(seed)).toBe('seen');
});

async function postAsAgent(seed: Seed, chatId: string, runId: string) {
    await connection.db.insert(chatMessagesTable).values({
        authorAgentId: seed.agentId,
        chatId,
        content: 'Hi all, I am Ada.',
        id: createOpaqueId('msg'),
        nonce: createOpaqueId('nonce'),
        runId,
        sequence: 1,
        serverId: seed.serverId,
        sessionGeneration: 1,
    });
}

test('a rename wakes the Captain with the request after reconnecting', async () => {
    const seed = await seedAgent(connection.db);
    const { serverId, agentId, agentHandle } = seed;
    const chatId = createOpaqueId('cht');
    await connection.db
        .insert(chatsTable)
        .values({ id: chatId, serverId, kind: 'channel', name: 'all', isAll: true });
    const { wake } = offlineDelivery(connection.db, seed);
    await enqueueRenameAnnouncement(
        connection.db,
        { displayName: 'Previous', handle: agentHandle },
        { id: agentId, serverId, displayName: 'Ada', handle: agentHandle }
    );
    const start = await wake();
    expect(start?.inbox).toHaveLength(1);
    expect(start?.inbox[0]).toMatchObject({
        chatId,
        senderHandle: 'haus',
        senderType: 'system',
        target: '#all',
    });
    expect(start?.inbox[0]?.content).toContain('Previous');
    expect(start?.inbox[0]?.content).toContain('Ada');
});

async function greet(seed: Seed) {
    const [existing] = await greetingRows(seed);
    const allChannelId = existing?.chatId ?? (await testAgentHome(connection.db, seed.serverId));
    await enqueueAgentGreeting(connection.db, {
        agentId: seed.agentId,
        allChannelId,
        serverId: seed.serverId,
    });
    return allChannelId;
}

async function settle(delivery: AgentDelivery, seed: Seed, runId: string) {
    await delivery.onAck({ agentId: seed.agentId, runId });
    await delivery.onTurnSettled(seed.computerId, summary(seed, runId, 'completed'));
}

async function greetingRows(seed: Seed) {
    return await connection.db
        .select({ chatId: agentInboxTable.chatId, state: agentInboxTable.state })
        .from(agentInboxTable)
        .where(
            and(
                eq(agentInboxTable.agentId, seed.agentId),
                eq(agentInboxTable.dedupeKey, greetingDedupeKey(seed.agentId))
            )
        );
}

async function greetingState(seed: Seed) {
    return (await greetingRows(seed))[0]?.state;
}

function summary(seed: Seed, runId: string, status: 'completed' | 'failed') {
    return {
        activity: { operations: [] },
        agentId: seed.agentId,
        endedAt: new Date().toISOString(),
        messageCount: status === 'completed' ? 1 : 0,
        modelId: 'fake-model',
        outputProduced: status === 'completed',
        runId,
        runtimeId: 'fake',
        startedAt: new Date().toISOString(),
        status,
        summary: 'ok',
        tokenUsage: null,
        type: 'turn',
        visibleMessages: [],
    } satisfies AgentTurnSummary;
}
