import { afterAll, beforeAll, beforeEach, expect, test } from 'bun:test';
import { hausAgentVersion } from '@haus/api';
import { eq } from 'drizzle-orm';
import { AgentDelivery } from '../src/agent-delivery/delivery.ts';
import { forgePilotAgentId } from '../src/issues/forge-pilot-config.ts';
import { forgePickupKey, queueForgeIdlePickup } from '../src/issues/forge-pilot-pickup.ts';
import { getIssueDetail } from '../src/issues/issue-list.ts';
import { updateIssue } from '../src/issues/issue-update.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { agentInboxTable, issuesTable } from '../src/postgres/schema.ts';
import { FakeTransport } from './agent-inbox-harness.ts';
import { createForgeBoard, forgeIssue } from './forge-pilot.fixture.ts';
import { issueInboxRows, type TaskBoard } from './issue-delivery.fixture.ts';
import { startMigratedDatabase, type TestDatabase } from './postgres-cluster.ts';
let cluster: TestDatabase;
let connection: HausConnection;
let board: TaskBoard;
const previousPilotFlag = process.env.HAUS_FORGE_PILOT;

beforeAll(async () => {
    process.env.HAUS_FORGE_PILOT = '1';
    cluster = await startMigratedDatabase();
    connection = await connectHausDatabase(cluster.databaseUrl);
    board = await createForgeBoard(connection);
});

beforeEach(async () => {
    process.env.HAUS_FORGE_PILOT = '1';
    await connection.db
        .delete(agentInboxTable)
        .where(eq(agentInboxTable.agentId, forgePilotAgentId));
    await connection.db.delete(issuesTable).where(eq(issuesTable.serverId, board.seed.serverId));
});

afterAll(async () => {
    if (previousPilotFlag === undefined) {
        delete process.env.HAUS_FORGE_PILOT;
    } else {
        process.env.HAUS_FORGE_PILOT = previousPilotFlag;
    }
    await connection?.close();
    await cluster?.stop();
});

test('a single-Issue pilot stays scoped through pickup and completion', async () => {
    const other = await forgeIssue(connection, board, 'Other', 'urgent');
    const selected = await forgeIssue(connection, board, 'Selected', 'low');
    const { serverId } = board.seed;
    const captain = { kind: 'captain', agentId: forgePilotAgentId } as const;
    process.env.HAUS_FORGE_PILOT = `${forgePilotAgentId}:`;
    expect(await queueForgeIdlePickup(connection.db)).toBeNull();
    process.env.HAUS_FORGE_PILOT = `${forgePilotAgentId}:${selected.id}`;
    const detail = (issueId: string) =>
        getIssueDetail(connection.db, captain, { issueId, serverId });
    expect((await detail(other.id)).pilot).toBeNull();
    expect((await detail(selected.id)).pilot).toBeTruthy();
    await Promise.all([queueForgeIdlePickup(connection.db), queueForgeIdlePickup(connection.db)]);
    const rows = await issueInboxRows(connection.db, forgePilotAgentId);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.dedupeKey).toBe(forgePickupKey(selected.id, selected.version));
    await connection.db
        .update(agentInboxTable)
        .set({ seenAt: new Date(), state: 'seen' })
        .where(eq(agentInboxTable.agentId, forgePilotAgentId));
    expect(await queueForgeIdlePickup(connection.db)).toBeNull();
    await updateIssue(connection.db, captain, {
        expectedVersion: selected.version,
        issueId: selected.id,
        patch: { state: 'done' },
        serverId,
    });
    expect(await queueForgeIdlePickup(connection.db)).toBeNull();
});

test('idle delivery waits for the matching Agent runner during deployment', async () => {
    const issue = await forgeIssue(connection, board, 'Inspect CLI', 'low');
    process.env.HAUS_FORGE_PILOT = `${forgePilotAgentId}:${issue.id}`;
    const runner = { agentVersion: '0.0.1', isOnline: () => true, send: () => true };
    const delivery = new AgentDelivery(connection.db, new FakeTransport(), undefined, runner);
    await delivery.sweep();
    expect(await issueInboxRows(connection.db, forgePilotAgentId)).toHaveLength(0);
    runner.agentVersion = hausAgentVersion;
    await delivery.sweep();
    expect(await issueInboxRows(connection.db, forgePilotAgentId)).toHaveLength(1);
});
