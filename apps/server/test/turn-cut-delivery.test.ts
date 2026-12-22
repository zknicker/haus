import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { AgentTurnSummary } from '@haus/api';
import { and, asc, eq } from 'drizzle-orm';
import { readDeliveryState } from '../src/agent-delivery/store.ts';
import { requestMemoryTidy } from '../src/memory-tidy/memory-tidy-queue.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import {
    agentDeliveryTable,
    agentInboxTable,
    agentTurnsTable,
    chatMessagesTable,
} from '../src/postgres/schema.ts';
import { deliverHuman, offlineDelivery, type Seed, seedAgent } from './agent-inbox-harness.ts';
import { startMigratedDatabase, type TestDatabase } from './postgres-cluster.ts';
import { settledTurn } from './settled-turn.fixture.ts';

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

test('a turn an update cut continues once, in a new run, with nobody writing', async () => {
    const { cutByUpdate, delivery, runner, seed } = await runningTurn();
    await delivery.onTurnSettled(seed.computerId, cutByUpdate());
    await delivery.sweep();
    await delivery.onAck({ agentId: seed.agentId, runId: runner.starts()[1]?.runId ?? '' });
    await delivery.sweep();

    const [, continuation, ...others] = runner.starts();
    expect(continuation).toMatchObject({
        chatId: null,
        drainItemIds: [],
        inbox: [],
        turnCut: { cause: 'update' },
    });
    expect(others).toEqual([]);
    expect(await turns(seed)).toEqual([{ failureKind: 'update', status: 'interrupted' }]);
    expect(await readDeliveryState(connection.db, seed.agentId)).toMatchObject({
        consecutiveFailures: 0,
        retryAfter: null,
    });

    await delivery.onTurnSettled(seed.computerId, {
        ...settledTurn(seed, continuation?.runId ?? ''),
        outputProduced: true,
    });
    await delivery.sweep();
    expect(runner.starts()).toHaveLength(2);
    expect(await continuations(seed)).toEqual(['seen']);
});

test('a cut turn that had run nothing gets its message again instead of a second wake', async () => {
    const { cutByUpdate, delivery, messageId, runner, seed } = await runningTurn();
    await delivery.onTurnSettled(seed.computerId, {
        ...cutByUpdate(),
        outputProduced: false,
        visibleMessages: [],
    });
    await delivery.sweep();

    const [, again, ...others] = runner.starts();
    expect(again?.turnCut).toBeUndefined();
    expect(again?.inbox.map((item) => item.id)).toEqual([messageId]);
    expect(others).toEqual([]);
    expect(await continuations(seed)).toEqual([]);
});

test('a crashed turn continues twice, then the third crash in a row stops it as failed', async () => {
    const { crashed, delivery, runner, seed } = await runningTurn();
    for (const crash of [1, 2, 3]) {
        expect(runner.starts()).toHaveLength(crash);
        await delivery.onTurnSettled(seed.computerId, crashed(runner.starts().at(-1)?.runId));
        await expireRetryAfter(seed);
        await delivery.sweep();
    }

    expect(runner.starts().map((start) => start.turnCut)).toEqual([
        undefined,
        { cause: 'restart' },
        { cause: 'restart' },
    ]);
    expect(await turns(seed)).toEqual([
        { failureKind: 'restart', status: 'interrupted' },
        { failureKind: 'restart', status: 'interrupted' },
        { failureKind: 'restart', status: 'failed' },
    ]);
    const state = await readDeliveryState(connection.db, seed.agentId);
    expect(state).toMatchObject({ lastFailureCode: 'runner-crashed', sameFailureStreak: 3 });
    expect(state?.pausedAt).not.toBeNull();
    expect(await continuations(seed)).toEqual(['seen', 'seen']);
});

test('a turn a person stopped never continues, even when an update cuts it too', async () => {
    const { cutByUpdate, delivery, runner, seed } = await runningTurn();
    await delivery.stop({ agentId: seed.agentId, serverId: seed.serverId });
    await delivery.onTurnSettled(seed.computerId, cutByUpdate());
    await delivery.start({ agentId: seed.agentId, serverId: seed.serverId });
    await delivery.sweep();

    expect(runner.starts().filter((start) => start.turnCut)).toEqual([]);
    expect(await continuations(seed)).toEqual([]);
});

test('a person stopping the continuation ends it for good', async () => {
    const { cutByUpdate, delivery, runner, seed } = await runningTurn();
    await delivery.onTurnSettled(seed.computerId, cutByUpdate());
    await delivery.sweep();
    expect(runner.starts()).toHaveLength(2);

    await delivery.stop({ agentId: seed.agentId, serverId: seed.serverId });
    await delivery.start({ agentId: seed.agentId, serverId: seed.serverId });
    await delivery.sweep();

    expect(runner.starts()).toHaveLength(2);
    expect(await continuations(seed)).toEqual(['seen']);
});

test('a crashed memory tidy keeps its own retry and never becomes a continuation', async () => {
    const seed = await seedAgent(connection.db);
    const { delivery, runner, transport } = offlineDelivery(connection.db, seed);
    transport.online.add(seed.computerId);
    runner.attach(seed.agentId);
    await requestMemoryTidy(connection.db, delivery, { ...seed, cause: 'compaction' });

    await delivery.onTurnSettled(seed.computerId, crashedTurn(seed, runner.starts()[0]?.runId));

    expect(runner.starts().at(-1)?.memoryTidy).toBeDefined();
    expect(await turns(seed)).toEqual([{ failureKind: 'restart', status: 'failed' }]);
    expect(await continuations(seed)).toEqual([]);
});

test('a draining runner gets no new run, keeps hearing about its own, and the next one gets the rest', async () => {
    const { delivery, runner, seed } = await runningTurn();
    const runId = runner.starts()[0]?.runId ?? '';
    await delivery.onAck({ agentId: seed.agentId, runId });
    runner.drain();

    await deliverHuman(connection.db, delivery, seed, { chatId: seed.captainChatId });
    expect(runner.framesOfType('notice')).toHaveLength(1);
    await delivery.onTurnSettled(seed.computerId, {
        ...settledTurn(seed, runId),
        outputProduced: true,
    });
    await delivery.sweep();
    expect(runner.starts()).toHaveLength(1);

    runner.attach(seed.agentId);
    await delivery.sweep();
    expect(runner.starts()).toHaveLength(2);
});

async function runningTurn() {
    const seed = await seedAgent(connection.db);
    const { delivery, runner, transport } = offlineDelivery(connection.db, seed);
    transport.online.add(seed.computerId);
    runner.attach(seed.agentId);
    const messageId = await deliverHuman(connection.db, delivery, seed, {
        chatId: seed.captainChatId,
        content: 'Ship the settings page.',
    });
    const [message] = await connection.db
        .select({
            chatId: chatMessagesTable.chatId,
            id: chatMessagesTable.id,
            sequence: chatMessagesTable.sequence,
        })
        .from(chatMessagesTable)
        .where(eq(chatMessagesTable.id, messageId));
    const read = { visibleMessages: message ? [message] : [] };
    const firstRunId = runner.starts()[0]?.runId ?? '';
    return {
        crashed: (runId = firstRunId) => ({ ...crashedTurn(seed, runId), ...read }),
        cutByUpdate: () => ({ ...cutTurn(seed, firstRunId), ...read }),
        delivery,
        messageId,
        runner,
        seed,
    };
}

function cutTurn(seed: Seed, runId: string) {
    return {
        ...settledTurn(seed, runId),
        failureCode: 'runner-replaced',
        failureKind: 'update',
        outputProduced: true,
        status: 'interrupted',
    } satisfies AgentTurnSummary;
}

function crashedTurn(seed: Seed, runId = '') {
    return {
        ...settledTurn(seed, runId),
        failureCode: 'runner-crashed',
        failureFingerprint: '0123456789abcdef',
        failureKind: 'restart',
        outputProduced: true,
        status: 'failed',
    } satisfies AgentTurnSummary;
}

async function expireRetryAfter(seed: Seed) {
    const state = await readDeliveryState(connection.db, seed.agentId);
    if (!state?.pausedAt) {
        await connection.db
            .update(agentDeliveryTable)
            .set({ retryAfter: new Date(Date.now() - 1000) })
            .where(eq(agentDeliveryTable.agentId, seed.agentId));
    }
}

async function turns(seed: Seed) {
    return await connection.db
        .select({ failureKind: agentTurnsTable.failureKind, status: agentTurnsTable.status })
        .from(agentTurnsTable)
        .where(eq(agentTurnsTable.agentId, seed.agentId))
        .orderBy(asc(agentTurnsTable.reportedAt));
}

async function continuations(seed: Seed) {
    const rows = await connection.db
        .select({ state: agentInboxTable.state })
        .from(agentInboxTable)
        .where(
            and(eq(agentInboxTable.agentId, seed.agentId), eq(agentInboxTable.source, 'turn_cut'))
        );
    return rows.map((row) => row.state);
}
