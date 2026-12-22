import { afterAll, beforeAll, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { maxAgentChainTurns } from '../src/agent-delivery/chain-budget.ts';
import { maxDrainRows } from '../src/agent-delivery/drain-selection.ts';
import { readDeliveryState } from '../src/agent-delivery/store.ts';
import { requestMemoryTidy } from '../src/memory-tidy/memory-tidy-queue.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { agentDeliveryTable } from '../src/postgres/schema.ts';
import { deliverHuman } from './agent-inbox-harness.ts';
import { startMigratedDatabase, type TestDatabase } from './postgres-cluster.ts';
import { settledTurn } from './settled-turn.fixture.ts';
import { continuations, runningTurn } from './turn-cut.fixture.ts';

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

test('a queued continuation waits for a runner that understands it while other work runs', async () => {
    const { cutByUpdate, delivery, runner, seed } = await runningTurn(connection.db);
    runner.attachOlder(seed.agentId);
    await delivery.onTurnSettled(seed.computerId, cutByUpdate());
    await delivery.sweep();
    expect(runner.starts()).toHaveLength(1);

    const messageId = await deliverHuman(connection.db, delivery, seed, {
        chatId: seed.captainChatId,
        content: 'Are you still there?',
    });
    const reply = runner.starts()[1];
    expect(reply?.inbox.map((item) => item.id)).toEqual([messageId]);
    expect(reply?.turnCut).toBeUndefined();
    await delivery.onTurnSettled(seed.computerId, settledTurn(seed, reply?.runId ?? ''));
    await delivery.sweep();
    expect(await continuations(connection.db, seed)).toEqual(['queued']);

    runner.attach(seed.agentId);
    await delivery.onRunnerReconnect();
    expect(runner.starts().slice(2)).toMatchObject([{ turnCut: { cause: 'update' } }]);
});

test('a continuation the older runner cannot take over is put back, and the Agent keeps working', async () => {
    const { cutByUpdate, delivery, runner, seed } = await runningTurn(connection.db);
    await delivery.onTurnSettled(seed.computerId, cutByUpdate());
    await delivery.sweep();
    await delivery.onAck({ agentId: seed.agentId, runId: runner.starts()[1]?.runId ?? '' });

    runner.attachOlder(seed.agentId);
    await delivery.onRunnerReconnect();
    expect(runner.starts()).toHaveLength(2);
    expect(await readDeliveryState(connection.db, seed.agentId)).toMatchObject({
        activeRunId: null,
    });

    await deliverHuman(connection.db, delivery, seed, { chatId: seed.captainChatId });
    const reply = runner.starts()[2];
    expect(reply?.turnCut).toBeUndefined();
    await delivery.onTurnSettled(seed.computerId, settledTurn(seed, reply?.runId ?? ''));

    runner.attach(seed.agentId);
    await delivery.onRunnerReconnect();
    expect(runner.starts().slice(3)).toMatchObject([{ turnCut: { cause: 'update' } }]);
});

test('a held continuation never makes a memory tidy step aside', async () => {
    const { cutByUpdate, delivery, runner, seed } = await runningTurn(connection.db);
    runner.attachOlder(seed.agentId);
    await delivery.onTurnSettled(seed.computerId, cutByUpdate());
    await requestMemoryTidy(connection.db, delivery, { ...seed, cause: 'compaction' });
    const tidy = runner.starts()[1];
    expect(tidy?.memoryTidy).toBeDefined();
    await delivery.onAck({ agentId: seed.agentId, runId: tidy?.runId ?? '' });

    await delivery.sweep();

    expect(runner.starts()).toHaveLength(2);
    expect(await readDeliveryState(connection.db, seed.agentId)).toMatchObject({
        activeRunId: tidy?.runId ?? '',
    });
});

test('a held continuation does not hide the Reminder that releases an Agent at its automation ceiling', async () => {
    const { cutByUpdate, delivery, runner, seed } = await runningTurn(connection.db);
    runner.attachOlder(seed.agentId);
    await delivery.onTurnSettled(seed.computerId, cutByUpdate());
    await connection.db
        .update(agentDeliveryTable)
        .set({ agentChainAdvancedAt: new Date(), agentChainTurns: maxAgentChainTurns })
        .where(eq(agentDeliveryTable.agentId, seed.agentId));

    const deliver = (dedupeKey: string, source: 'reminder' | 'trigger') =>
        delivery.deliver({
            agentId: seed.agentId,
            chatId: seed.captainChatId,
            content: `${source} work`,
            dedupeKey: `${dedupeKey}_${seed.agentId}`,
            serverId: seed.serverId,
            source,
        });
    for (let index = 0; index <= maxDrainRows; index += 1) {
        await deliver(`trf_${index}`, 'trigger');
    }
    expect(runner.starts()).toHaveLength(1);
    await deliver('reminder', 'reminder');

    const [, released, ...others] = runner.starts();
    expect(released).toMatchObject({ drainItemIds: [`reminder_${seed.agentId}`] });
    expect(released?.turnCut).toBeUndefined();
    expect(others).toEqual([]);
});
