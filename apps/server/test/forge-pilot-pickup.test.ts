import { afterAll, beforeAll, beforeEach, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { enqueueInboxItem } from '../src/agent-delivery/store.ts';
import { forgePilotAgentId } from '../src/issues/forge-pilot-config.ts';
import { forgePickupKey, queueForgeIdlePickup } from '../src/issues/forge-pilot-pickup.ts';
import { createIssue } from '../src/issues/issue-create.ts';
import { retireIssueAssignments } from '../src/issues/issue-inbox.ts';
import { getIssueDetail } from '../src/issues/issue-list.ts';
import { updateIssue } from '../src/issues/issue-update.ts';
import { setIssueWait } from '../src/issues/issue-waits.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import {
    agentDeliveryTable,
    agentInboxTable,
    issuesTable,
    issueTaskLinksTable,
} from '../src/postgres/schema.ts';
import { createForgeBoard, forgeIssue } from './forge-pilot.fixture.ts';
import { issueInboxRows, insertTaskPlace, type TaskBoard } from './issue-delivery.fixture.ts';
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
    await connection.db
        .delete(agentInboxTable)
        .where(eq(agentInboxTable.agentId, forgePilotAgentId));
    await connection.db.delete(issuesTable).where(eq(issuesTable.serverId, board.seed.serverId));
    await connection.db
        .update(agentDeliveryTable)
        .set({ stopped: false })
        .where(eq(agentDeliveryTable.agentId, forgePilotAgentId));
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

test('idle pickup chooses one eligible Issue by priority and dedupes it', async () => {
    const urgent = await forgeIssue(connection, board, 'Urgent signal', 'urgent');
    await forgeIssue(connection, board, 'High signal', 'high');
    const waiting = await forgeIssue(connection, board, 'Already waiting', 'normal');
    await setIssueWait(connection.db, {
        issueId: waiting.id,
        nextCheckAt: new Date(Date.now() + 86_400_000),
        owner: { kind: 'user', userId: board.seed.userId },
        reason: 'external refresh',
        serverId: board.seed.serverId,
    });
    const first = await queueForgeIdlePickup(connection.db);
    expect(first).toEqual({ agentId: forgePilotAgentId, serverId: board.seed.serverId });

    const rows = await issueInboxRows(connection.db, forgePilotAgentId);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.dedupeKey).toBe(forgePickupKey(urgent.id, urgent.version));
    expect(JSON.parse(rows[0]?.content ?? '{}')).toMatchObject({
        code: urgent.code,
        issueId: urgent.id,
        pickup: { channelName: 'product' },
    });
    expect(await queueForgeIdlePickup(connection.db)).toBeNull();
});

test('idle pickup leaves Backlog, claimed, stopped and human-priority work alone', async () => {
    await forgeIssue(connection, board, 'Backlog', 'urgent', 'backlog');
    const claimed = await forgeIssue(connection, board, 'Claimed', 'urgent');
    const taskId = await insertTaskPlace(connection.db, board, 'Existing work');
    await connection.db
        .update(issuesTable)
        .set({ assigneeAgentId: null, assigneeTaskId: taskId })
        .where(eq(issuesTable.id, claimed.id));
    await forgeIssue(connection, board, 'Stopped', 'urgent');
    await connection.db
        .update(agentDeliveryTable)
        .set({ stopped: true })
        .where(eq(agentDeliveryTable.agentId, forgePilotAgentId));
    expect(await queueForgeIdlePickup(connection.db)).toBeNull();
    await connection.db
        .update(agentDeliveryTable)
        .set({ stopped: false })
        .where(eq(agentDeliveryTable.agentId, forgePilotAgentId));
    await enqueueInboxItem(connection.db, {
        agentId: forgePilotAgentId,
        chatId: board.seed.channelId,
        content: 'human priority',
        dedupeKey: `human:${board.seed.serverId}`,
        mentioned: true,
        serverId: board.seed.serverId,
        source: 'human',
    });
    expect(await queueForgeIdlePickup(connection.db)).toBeNull();
    const [human] = await connection.db
        .select({ source: agentInboxTable.source })
        .from(agentInboxTable)
        .where(eq(agentInboxTable.dedupeKey, `human:${board.seed.serverId}`));
    expect(human?.source).toBe('human');
});

test('an active linked Task blocks an independent pickup', async () => {
    const linked = await forgeIssue(connection, board, 'Already has a Task', 'urgent');
    const taskId = await insertTaskPlace(connection.db, board, 'Investigate existing work');
    await connection.db.insert(issueTaskLinksTable).values({
        issueId: linked.id,
        linkedByUserId: board.seed.userId,
        serverId: board.seed.serverId,
        taskId,
    });

    expect(await queueForgeIdlePickup(connection.db)).toBeNull();
    expect(await issueInboxRows(connection.db, forgePilotAgentId)).toHaveLength(0);
});

test('a later Forge handoff gets a new pickup key after an earlier pickup is consumed', async () => {
    const issue = await forgeIssue(connection, board, 'Reassigned pickup', 'urgent');
    expect(await queueForgeIdlePickup(connection.db)).toEqual({
        agentId: forgePilotAgentId,
        serverId: board.seed.serverId,
    });
    await connection.db
        .update(agentInboxTable)
        .set({ seenAt: new Date(), state: 'seen' })
        .where(eq(agentInboxTable.dedupeKey, forgePickupKey(issue.id, issue.version)));

    const away = await updateIssue(
        connection.db,
        { kind: 'user', userId: board.seed.userId },
        {
            expectedVersion: issue.version,
            issueId: issue.id,
            patch: { assignee: { kind: 'user', userId: board.seed.userId } },
            serverId: board.seed.serverId,
        }
    );
    const back = await updateIssue(
        connection.db,
        { kind: 'user', userId: board.seed.userId },
        {
            expectedVersion: away.issue.version,
            issueId: issue.id,
            patch: { assignee: { agentId: forgePilotAgentId, kind: 'captain' } },
            serverId: board.seed.serverId,
        }
    );
    await retireIssueAssignments(connection.db, {
        issueId: issue.id,
        serverId: board.seed.serverId,
    });

    expect(await queueForgeIdlePickup(connection.db)).toEqual({
        agentId: forgePilotAgentId,
        serverId: board.seed.serverId,
    });
    const rows = await issueInboxRows(connection.db, forgePilotAgentId);
    expect(rows.map((row) => row.dedupeKey)).toEqual([
        forgePickupKey(issue.id, issue.version),
        forgePickupKey(issue.id, back.issue.version),
    ]);
});

test('reassignment retires a queued pickup before a later Forge handoff', async () => {
    const issue = await forgeIssue(connection, board, 'Retire stale pickup', 'urgent');
    await queueForgeIdlePickup(connection.db);
    const away = await updateIssue(
        connection.db,
        { kind: 'user', userId: board.seed.userId },
        {
            expectedVersion: issue.version,
            issueId: issue.id,
            patch: { assignee: { kind: 'user', userId: board.seed.userId } },
            serverId: board.seed.serverId,
        }
    );
    expect(await issueInboxRows(connection.db, forgePilotAgentId)).toHaveLength(0);
    await updateIssue(
        connection.db,
        { kind: 'user', userId: board.seed.userId },
        {
            expectedVersion: away.issue.version,
            issueId: issue.id,
            patch: { assignee: { agentId: forgePilotAgentId, kind: 'captain' } },
            serverId: board.seed.serverId,
        }
    );
    await retireIssueAssignments(connection.db, {
        issueId: issue.id,
        serverId: board.seed.serverId,
    });
    expect(await queueForgeIdlePickup(connection.db)).toEqual({
        agentId: forgePilotAgentId,
        serverId: board.seed.serverId,
    });
});

test('the pilot flag keeps idle pickup off by default', async () => {
    await forgeIssue(connection, board, 'Opted out', 'urgent');
    process.env.HAUS_FORGE_PILOT = '0';
    expect(await queueForgeIdlePickup(connection.db)).toBeNull();
    process.env.HAUS_FORGE_PILOT = '1';
});

test('a direct assignment records receipt and the Task Forge actually started', async () => {
    const captain = { kind: 'captain', agentId: forgePilotAgentId } as const;
    const { serverId, channelId } = board.seed;
    const { issue } = await createIssue(connection.db, captain, {
        assignee: captain,
        projectId: channelId,
        serverId,
        state: 'todo',
        title: 'New pickup',
    });
    const input = { issueId: issue.id, serverId };
    const detail = async () => await getIssueDetail(connection.db, captain, input);
    expect((await detail()).pilot?.assignment.seenAt).toBeNull();
    await Promise.all([queueForgeIdlePickup(connection.db), queueForgeIdlePickup(connection.db)]);
    expect(await issueInboxRows(connection.db, forgePilotAgentId)).toHaveLength(1);
    const seenAt = new Date();
    await connection.db
        .update(agentInboxTable)
        .set({ seenAt, state: 'seen' })
        .where(eq(agentInboxTable.dedupeKey, forgePickupKey(issue.id, issue.version)));
    expect((await detail()).pilot?.assignment.seenAt).toBe(seenAt.toISOString());
    const taskId = await insertTaskPlace(connection.db, board, 'Fix the bug', captain);
    await updateIssue(connection.db, captain, {
        ...input,
        expectedVersion: issue.version,
        patch: { state: 'in_progress', assignee: { kind: 'task', taskId } },
    });
    expect((await detail()).pilot?.task?.id).toBe(taskId);
    await forgeIssue(connection, board, 'Another todo', 'high');
    expect(await queueForgeIdlePickup(connection.db)).toBeNull();
});

test('existing Todos without assignment events are eligible once', async () => {
    process.env.HAUS_FORGE_PILOT = '0';
    const captain = { kind: 'captain', agentId: forgePilotAgentId } as const;
    const { issue } = await createIssue(connection.db, captain, {
        assignee: captain,
        projectId: board.seed.channelId,
        serverId: board.seed.serverId,
        state: 'todo',
        title: 'Older work',
    });
    process.env.HAUS_FORGE_PILOT = '1';
    await queueForgeIdlePickup(connection.db);
    const rows = await issueInboxRows(connection.db, forgePilotAgentId);
    expect(rows[0]?.dedupeKey).toBe(forgePickupKey(issue.id, 1));
    expect(await queueForgeIdlePickup(connection.db)).toBeNull();
});
