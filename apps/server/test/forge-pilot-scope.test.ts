import { afterAll, beforeAll, beforeEach, expect, test } from 'bun:test';
import { hausAgentVersion } from '@haus/api';
import { eq } from 'drizzle-orm';
import { planBusyNotice } from '../src/agent-delivery/busy-notice.ts';
import { AgentDelivery } from '../src/agent-delivery/delivery.ts';
import { readDrainCandidates } from '../src/agent-delivery/drain-selection.ts';
import { ensureDeliveryState, enqueueInboxItem } from '../src/agent-delivery/store.ts';
import { forgePilotAgentId } from '../src/issues/forge-pilot-config.ts';
import { listIdleCandidates, enqueueIdlePickup } from '../src/issues/idle-issue-pickup.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { agentInboxTable, issuesTable } from '../src/postgres/schema.ts';
import { FakeTransport } from './agent-inbox-harness.ts';
import { createForgeBoard, forgeIssue } from './forge-pilot.fixture.ts';
import { issueInboxRows, type TaskBoard } from './issue-delivery.fixture.ts';
import { startMigratedDatabase, type TestDatabase } from './postgres-cluster.ts';
let cluster: TestDatabase;
let connection: HausConnection;
let board: TaskBoard;

beforeAll(async () => {
    cluster = await startMigratedDatabase();
    connection = await connectHausDatabase(cluster.databaseUrl);
    board = await createForgeBoard(connection);
});

beforeEach(async () => {
    await connection.db
        .delete(agentInboxTable)
        .where(eq(agentInboxTable.serverId, board.seed.serverId));
    await connection.db.delete(issuesTable).where(eq(issuesTable.serverId, board.seed.serverId));
});

afterAll(async () => {
    await connection?.close();
    await cluster?.stop();
});

test('every Captain is eligible independently and new human work wins between scan and claim', async () => {
    const { agentId, serverId, channelId } = board.seed;
    const first = await forgeIssue(connection, board, 'First', 'urgent');
    await forgeIssue(connection, board, 'Second', 'low');
    await connection.db
        .update(issuesTable)
        .set({ assigneeAgentId: agentId })
        .where(eq(issuesTable.id, first.id));
    await ensureDeliveryState(connection.db, { agentId, serverId });
    const eligible = await listIdleCandidates(connection.db);
    expect(eligible.map((row) => row.agentId).sort()).toEqual([agentId, forgePilotAgentId].sort());
    await enqueueInboxItem(connection.db, {
        agentId,
        serverId,
        chatId: channelId,
        content: 'Please check this now',
        dedupeKey: 'human:first',
        mentioned: true,
        source: 'human',
    });
    expect(await enqueueIdlePickup(connection.db, agentId)).toBeNull();
    expect(await enqueueIdlePickup(connection.db, forgePilotAgentId)).toEqual({
        agentId: forgePilotAgentId,
        serverId,
    });
    expect(await issueInboxRows(connection.db, agentId)).toHaveLength(0);
});

test('a human message leads a retried pickup without a busy pickup notice', async () => {
    const { serverId, channelId } = board.seed;
    const agentId = forgePilotAgentId;
    await forgeIssue(connection, board, 'Retry', 'high');
    expect(await enqueueIdlePickup(connection.db, agentId)).toBeTruthy();
    expect(
        await planBusyNotice(connection.db, { agentId, serverId, runId: 'run_busy' })
    ).toBeNull();
    await enqueueInboxItem(connection.db, {
        agentId,
        serverId,
        chatId: channelId,
        content: 'Question',
        dedupeKey: 'human:retry',
        mentioned: true,
        source: 'human',
    });
    const drain = await readDrainCandidates(connection.db, agentId);
    expect(drain.lead?.source).toBe('human');
    expect(drain.candidates.map((row) => row.source)).toEqual(['human']);
});

test('idle delivery waits for the matching Agent runner during deployment', async () => {
    await forgeIssue(connection, board, 'Inspect CLI', 'low');
    const runner = {
        agentVersion: '0.0.1',
        isOnline: () => true,
        send: () => true,
        understands: () => true,
    };
    const delivery = new AgentDelivery(connection.db, new FakeTransport(), undefined, runner);
    await delivery.sweep();
    expect(await issueInboxRows(connection.db, forgePilotAgentId)).toHaveLength(0);
    runner.agentVersion = hausAgentVersion;
    await delivery.sweep();
    expect(await issueInboxRows(connection.db, forgePilotAgentId)).toHaveLength(1);
});
