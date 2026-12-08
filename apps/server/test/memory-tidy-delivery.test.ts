import { afterAll, beforeAll, expect, test } from 'bun:test';
import { and, eq } from 'drizzle-orm';
import * as store from '../src/agent-delivery/store.ts';
import { requestMemoryTidy } from '../src/memory-tidy/memory-tidy-queue.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { agentInboxTable, agentRunTriggersTable, agentTurnsTable } from '../src/postgres/schema.ts';
import { agentTurnTrigger } from '../src/server-agents/agent-turn-trigger.ts';
import { deliverHuman, offlineDelivery, type Seed, seedAgent } from './agent-inbox-harness.ts';
import { startMigratedDatabase, type TestDatabase } from './postgres-cluster.ts';
import { settledTurn } from './settled-turn-fixture.ts';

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

async function attached() {
    const seed = await seedAgent(connection.db);
    const harness = offlineDelivery(connection.db, seed);
    harness.transport.online.add(seed.computerId);
    harness.runner.attach(seed.agentId);
    return { ...harness, seed };
}

async function tidyRows(seed: Seed) {
    return await connection.db
        .select({ content: agentInboxTable.content, state: agentInboxTable.state })
        .from(agentInboxTable)
        .where(
            and(
                eq(agentInboxTable.agentId, seed.agentId),
                eq(agentInboxTable.source, 'memory_tidy')
            )
        );
}

test('a turn that compacted queues one tidy, which runs chatless once the Agent is idle', async () => {
    const { delivery, runner, seed } = await attached();
    await deliverHuman(connection.db, delivery, seed, { chatId: seed.captainChatId });
    const [human] = runner.starts();

    await delivery.onTurnSettled(seed.computerId, {
        ...settledTurn(seed, human?.runId ?? ''),
        compacted: true,
    });

    const tidy = runner.starts().at(-1);
    expect(tidy).toMatchObject({
        chatId: null,
        drainItemIds: [],
        inbox: [],
        memoryTidy: { cause: 'compaction' },
        modelId: human?.modelId,
        unreadElsewhere: [],
        warmDrainItemIds: [],
    });
    expect(tidy?.memoryTidy?.id).toStartWith(`memory-tidy:${seed.agentId}:`);
    const [trigger] = await connection.db
        .select({ chatId: agentRunTriggersTable.chatId, source: agentRunTriggersTable.source })
        .from(agentRunTriggersTable)
        .where(eq(agentRunTriggersTable.runId, tidy?.runId ?? ''));
    expect(trigger).toEqual({ chatId: null, source: 'memory_tidy' });
});

test('a second trigger within a day queues nothing, and a crossing a day later queues one', async () => {
    const { delivery, runner, seed } = await attached();
    expect(await requestMemoryTidy(connection.db, delivery, { ...seed, cause: 'compaction' })).toBe(
        true
    );
    const [tidy] = runner.starts();
    await delivery.onTurnSettled(seed.computerId, settledTurn(seed, tidy?.runId ?? ''));

    expect(await requestMemoryTidy(connection.db, delivery, { ...seed, cause: 'compaction' })).toBe(
        false
    );
    await deliverHuman(connection.db, delivery, seed, { chatId: seed.captainChatId });
    const human = runner.starts().at(-1);
    await delivery.onTurnSettled(seed.computerId, {
        ...settledTurn(seed, human?.runId ?? ''),
        memoryCrossedWarning: true,
    });
    expect(runner.starts()).toHaveLength(2);
    expect(await tidyRows(seed)).toHaveLength(1);

    await connection.db
        .update(agentInboxTable)
        .set({ createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000) })
        .where(eq(agentInboxTable.source, 'memory_tidy'));
    await deliverHuman(connection.db, delivery, seed, { chatId: seed.captainChatId });
    const next = runner.starts().at(-1);
    await delivery.onTurnSettled(seed.computerId, {
        ...settledTurn(seed, next?.runId ?? ''),
        memoryCrossedWarning: true,
    });
    expect(runner.starts().at(-1)?.memoryTidy).toMatchObject({ cause: 'memory-warning' });
    expect(await tidyRows(seed)).toHaveLength(2);
});

test('a tidy waits behind a running turn and yields when real work arrives', async () => {
    const { delivery, runner, seed } = await attached();
    await deliverHuman(connection.db, delivery, seed, { chatId: seed.captainChatId });
    const [human] = runner.starts();
    await requestMemoryTidy(connection.db, delivery, { ...seed, cause: 'compaction' });
    expect(runner.starts().filter((start) => start.memoryTidy)).toEqual([]);

    await delivery.onTurnSettled(seed.computerId, settledTurn(seed, human?.runId ?? ''));
    const tidy = runner.starts().at(-1);
    expect(tidy?.memoryTidy?.cause).toBe('compaction');
    await delivery.onAck({ agentId: seed.agentId, runId: tidy?.runId ?? '' });
    expect(runner.framesOfType('stop')).toEqual([]);

    await deliverHuman(connection.db, delivery, seed, { chatId: seed.captainChatId });
    expect(runner.framesOfType('stop')).toEqual([
        { agentId: seed.agentId, runId: tidy?.runId ?? '', type: 'stop' },
    ]);
    const after = runner.starts().at(-1);
    expect(after).toMatchObject({ chatId: seed.captainChatId });
    expect(after?.memoryTidy).toBeUndefined();
    expect((await tidyRows(seed)).map((row) => row.state)).toEqual(['queued']);

    await delivery.onTurnSettled(seed.computerId, settledTurn(seed, after?.runId ?? ''));
    expect(runner.starts().at(-1)?.memoryTidy?.id).toBe(tidy?.memoryTidy?.id ?? '');
});

test('a settled tidy is one Activity row carrying its one-line summary', async () => {
    const { delivery, runner, seed } = await attached();
    await requestMemoryTidy(connection.db, delivery, { ...seed, cause: 'compaction' });
    const [tidy] = runner.starts();
    await delivery.onTurnSettled(seed.computerId, {
        ...settledTurn(seed, tidy?.runId ?? ''),
        summary: 'Moved billing detail to notes/billing.md.',
    });

    const [turn] = await connection.db
        .select({ status: agentTurnsTable.status, summary: agentTurnsTable.summary })
        .from(agentTurnsTable)
        .where(eq(agentTurnsTable.runId, tidy?.runId ?? ''));
    expect(turn).toEqual({
        status: 'completed',
        summary: 'Moved billing detail to notes/billing.md.',
    });
    expect(
        agentTurnTrigger({
            chatId: null,
            source: 'memory_tidy',
            summary: turn?.summary ?? null,
            visible: false,
            workId: tidy?.memoryTidy?.id ?? '',
        })
    ).toEqual({ kind: 'memory_tidy', summary: 'Moved billing detail to notes/billing.md.' });
    expect((await tidyRows(seed)).map((row) => row.state)).toEqual(['seen']);
});

test('an outstanding tidy blocks another however old it is, and a tidy never yields to a tidy', async () => {
    const { delivery, runner, seed } = await attached();
    runner.detach();
    expect(await requestMemoryTidy(connection.db, delivery, { ...seed, cause: 'compaction' })).toBe(
        true
    );
    await connection.db
        .update(agentInboxTable)
        .set({ createdAt: new Date(Date.now() - 48 * 60 * 60 * 1000) })
        .where(eq(agentInboxTable.agentId, seed.agentId));
    expect(await requestMemoryTidy(connection.db, delivery, { ...seed, cause: 'compaction' })).toBe(
        false
    );

    runner.attach(seed.agentId);
    await delivery.dispatchAgent(seed.agentId, seed.serverId);
    const [tidy] = runner.starts();
    await delivery.onAck({ agentId: seed.agentId, runId: tidy?.runId ?? '' });
    await store.enqueueInboxItem(connection.db, {
        agentId: seed.agentId,
        chatId: null,
        content: JSON.stringify({ ...tidy?.memoryTidy, id: 'memory-tidy:stray' }),
        dedupeKey: 'memory-tidy:stray',
        serverId: seed.serverId,
        source: 'memory_tidy',
    });
    await delivery.dispatchAgent(seed.agentId, seed.serverId);
    expect(runner.framesOfType('stop')).toEqual([]);
    expect(runner.starts()).toHaveLength(1);
});

test('a failing tidy retries on its own, never backs off real work, and gives up after three', async () => {
    const { delivery, runner, seed } = await attached();
    await requestMemoryTidy(connection.db, delivery, { ...seed, cause: 'compaction' });
    const failed = (runId: string) =>
        delivery.onTurnSettled(seed.computerId, {
            ...settledTurn(seed, runId),
            failureKind: 'transport',
            status: 'failed',
        });

    for (const attempt of [1, 2, 3]) {
        const tidy = runner.starts().at(-1);
        expect(tidy?.memoryTidy?.cause).toBe('compaction');
        expect(runner.starts()).toHaveLength(attempt);
        await failed(tidy?.runId ?? '');
    }
    expect(runner.starts()).toHaveLength(3);
    expect((await tidyRows(seed)).map((row) => row.state)).toEqual(['seen']);
    expect(await store.readDeliveryState(connection.db, seed.agentId)).toMatchObject({
        consecutiveFailures: 0,
        pausedAt: null,
        retryAfter: null,
    });

    await deliverHuman(connection.db, delivery, seed, { chatId: seed.captainChatId });
    expect(runner.starts().at(-1)).toMatchObject({ chatId: seed.captainChatId });
});
