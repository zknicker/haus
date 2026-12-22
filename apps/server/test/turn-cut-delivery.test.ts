import { afterAll, beforeAll, expect, test } from 'bun:test';
import { readDeliveryState } from '../src/agent-delivery/store.ts';
import { requestMemoryTidy } from '../src/memory-tidy/memory-tidy-queue.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { deliverHuman, offlineDelivery, seedAgent } from './agent-inbox-harness.ts';
import { startMigratedDatabase, type TestDatabase } from './postgres-cluster.ts';
import { settledTurn } from './settled-turn.fixture.ts';
import {
    continuations,
    crashedTurn,
    expireRetryAfter,
    runningTurn,
    turns,
} from './turn-cut.fixture.ts';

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
    const { cutByUpdate, delivery, runner, seed } = await runningTurn(connection.db);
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
    expect(await turns(connection.db, seed)).toEqual([
        { failureKind: 'update', status: 'interrupted' },
    ]);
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
    expect(await continuations(connection.db, seed)).toEqual(['seen']);
});

test('a cut turn that had run nothing gets its message again instead of a second wake', async () => {
    const { cutByUpdate, delivery, messageId, runner, seed } = await runningTurn(connection.db);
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
    expect(await continuations(connection.db, seed)).toEqual([]);
});

test('a crashed turn continues twice, then the third crash in a row stops it as failed', async () => {
    const { crashed, delivery, runner, seed } = await runningTurn(connection.db);
    for (const crash of [1, 2, 3]) {
        expect(runner.starts()).toHaveLength(crash);
        await delivery.onTurnSettled(seed.computerId, crashed(runner.starts().at(-1)?.runId));
        await expireRetryAfter(connection.db, seed);
        await delivery.sweep();
    }

    expect(runner.starts().map((start) => start.turnCut)).toEqual([
        undefined,
        { cause: 'restart' },
        { cause: 'restart' },
    ]);
    expect(await turns(connection.db, seed)).toEqual([
        { failureKind: 'restart', status: 'interrupted' },
        { failureKind: 'restart', status: 'interrupted' },
        { failureKind: 'restart', status: 'failed' },
    ]);
    const state = await readDeliveryState(connection.db, seed.agentId);
    expect(state).toMatchObject({ lastFailureCode: 'runner-crashed', sameFailureStreak: 3 });
    expect(state?.pausedAt).not.toBeNull();
    expect(await continuations(connection.db, seed)).toEqual(['seen', 'seen']);
});

test('a turn a person stopped never continues, even when an update cuts it too', async () => {
    const { cutByUpdate, delivery, runner, seed } = await runningTurn(connection.db);
    await delivery.stop({ agentId: seed.agentId, serverId: seed.serverId });
    await delivery.onTurnSettled(seed.computerId, cutByUpdate());
    expect(await turns(connection.db, seed)).toEqual([
        { failureKind: null, status: 'interrupted' },
    ]);
    await delivery.start({ agentId: seed.agentId, serverId: seed.serverId });
    await delivery.sweep();

    expect(runner.starts().filter((start) => start.turnCut)).toEqual([]);
    expect(await continuations(connection.db, seed)).toEqual([]);
});

test('a person stopping the continuation ends it for good', async () => {
    const { cutByUpdate, delivery, runner, seed } = await runningTurn(connection.db);
    await delivery.onTurnSettled(seed.computerId, cutByUpdate());
    await delivery.sweep();
    expect(runner.starts()).toHaveLength(2);

    await delivery.stop({ agentId: seed.agentId, serverId: seed.serverId });
    await delivery.start({ agentId: seed.agentId, serverId: seed.serverId });
    await delivery.sweep();

    expect(runner.starts()).toHaveLength(2);
    expect(await continuations(connection.db, seed)).toEqual(['seen']);
});

test('a crashed memory tidy keeps its own retry and never becomes a continuation', async () => {
    const seed = await seedAgent(connection.db);
    const { delivery, runner, transport } = offlineDelivery(connection.db, seed);
    transport.online.add(seed.computerId);
    runner.attach(seed.agentId);
    await requestMemoryTidy(connection.db, delivery, { ...seed, cause: 'compaction' });

    await delivery.onTurnSettled(seed.computerId, crashedTurn(seed, runner.starts()[0]?.runId));

    expect(runner.starts().at(-1)?.memoryTidy).toBeDefined();
    expect(await turns(connection.db, seed)).toEqual([
        { failureKind: 'restart', status: 'failed' },
    ]);
    expect(await continuations(connection.db, seed)).toEqual([]);
});

test('a draining runner gets no new run, keeps hearing about its own, and the next one gets the rest', async () => {
    const { delivery, runner, seed } = await runningTurn(connection.db);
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

test('a crash reported again after its turn settled keeps the turn paused, not failed', async () => {
    const { crashed, delivery, seed } = await runningTurn(connection.db);
    await delivery.onTurnSettled(seed.computerId, crashed());
    await delivery.onTurnSettled(seed.computerId, crashed());

    expect(await turns(connection.db, seed)).toEqual([
        { failureKind: 'restart', status: 'interrupted' },
    ]);
    expect(await continuations(connection.db, seed)).toHaveLength(1);
});
