import { afterAll, beforeAll, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { agentsTable, computersTable } from '../src/postgres/schema.ts';
import { configureAgent } from '../src/server-agents/configure-agent.ts';
import { deliverHuman } from './agent-inbox-harness.ts';
import { startMigratedDatabase, type TestDatabase } from './postgres-cluster.ts';
import { continuations, runningTurn, turns } from './turn-cut.fixture.ts';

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

test('a cut turn whose Agent moves to a new session ends as failed and hands over its messages', async () => {
    const { cutByUpdate, delivery, runner, seed } = await runningTurn(connection.db);
    const runId = runner.starts()[0]?.runId ?? '';
    await delivery.onAck({ agentId: seed.agentId, runId });
    const messageId = await deliverHuman(connection.db, delivery, seed, {
        chatId: seed.captainChatId,
        content: 'Use the blue icon.',
    });
    await delivery.onNoticeAck({ agentId: seed.agentId, runId, workIds: [messageId] });
    await connection.db
        .update(agentsTable)
        .set({ desiredModelId: 'other-model' })
        .where(eq(agentsTable.id, seed.agentId));

    await delivery.onTurnSettled(seed.computerId, cutByUpdate());
    await delivery.sweep();

    const [, next, ...others] = runner.starts();
    expect(next).toMatchObject({ modelId: 'other-model', sessionGeneration: 2 });
    expect(next?.turnCut).toBeUndefined();
    expect(next?.inbox.map((item) => item.id)).toEqual([messageId]);
    expect(others).toEqual([]);
    expect(await continuations(connection.db, seed)).toEqual([]);
    expect(await turns(connection.db, seed)).toEqual([{ failureKind: 'update', status: 'failed' }]);
});

test('a continuation still waiting when its Agent changes model is dropped with its session', async () => {
    const { cutByUpdate, delivery, runner, seed } = await runningTurn(connection.db);
    await delivery.onTurnSettled(seed.computerId, cutByUpdate());
    runner.detach();
    await connection.db
        .update(computersTable)
        .set({
            reportedInventory: {
                runtimes: [
                    {
                        id: 'fake',
                        label: 'Fake',
                        models: [{ id: 'other-model', label: 'Other model' }],
                    },
                ],
            },
        })
        .where(eq(computersTable.id, seed.computerId));

    await configureAgent(
        connection.db,
        { id: seed.userId },
        {
            agentId: seed.agentId,
            modelId: 'other-model',
            runtimeId: 'fake',
            serverId: seed.serverId,
        }
    );
    runner.attach(seed.agentId);
    await delivery.onRunnerReconnect();

    expect(runner.starts()).toHaveLength(1);
    expect(await continuations(connection.db, seed)).toEqual(['seen']);
});
