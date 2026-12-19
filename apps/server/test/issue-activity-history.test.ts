import { afterAll, beforeAll, expect, test } from 'bun:test';
import { and, eq, sql } from 'drizzle-orm';
import { listIssueActivity } from '../src/issues/issue-activity.ts';
import { linkIssueTask } from '../src/issues/issue-links.ts';
import { getIssueDetail } from '../src/issues/issue-list.ts';
import { updateIssue } from '../src/issues/issue-update.ts';
import { setIssueWait } from '../src/issues/issue-waits.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { agentInboxTable, channelParticipantsTable } from '../src/postgres/schema.ts';
import { tickReminders } from '../src/reminders/scheduler.ts';
import { deliverHuman, offlineDelivery } from './agent-inbox-harness.ts';
import { assignNewIssue, insertCrewTask, seedTaskBoard } from './issue-delivery.fixture.ts';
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

test('an assignment, pause, delivered review, manual Task link and closure remain separate', async () => {
    const { db } = connection;
    const board = await seedTaskBoard(db);
    const { agentId, serverId, userId, channelId, captainChatId } = board.seed;
    const captain = { kind: 'captain', agentId } as const;
    const member = { kind: 'user', userId } as const;
    const { delivery } = offlineDelivery(db, board.seed);
    await deliverHuman(db, delivery, board.seed, { chatId: captainChatId });
    await db.insert(channelParticipantsTable).values({ chatId: channelId, serverId, userId });
    const { issue } = await assignNewIssue(db, board, 'Check that reminders keep ticking');
    const ref = { serverId, issueId: issue.id };
    const feed = () => listIssueActivity(db, member, serverId);
    const serve = (source: string) =>
        db
            .update(agentInboxTable)
            .set({ servedAt: sql`clock_timestamp()`, state: 'served', runId: 'run_review' })
            .where(and(eq(agentInboxTable.agentId, agentId), eq(agentInboxTable.source, source)));
    expect(await feed()).toEqual([]);
    await serve('issue_assignment');
    const started = await updateIssue(db, captain, {
        ...ref,
        expectedVersion: issue.version,
        patch: { state: 'in_progress' },
    });
    const nextCheckAt = new Date(Date.now() + 180000);
    const wait = { ...ref, owner: captain, nextCheckAt, reason: 'Check again in three minutes' };
    await setIssueWait(db, wait);
    await setIssueWait(db, wait);
    const paused = await feed();
    expect(paused).toMatchObject([
        { kind: 'wait', reason: wait.reason, nextCheckAt: nextCheckAt.toISOString() },
        { kind: 'move', to: 'in_progress' },
        { kind: 'pickup' },
    ]);
    await tickReminders(db, { now: () => new Date(nextCheckAt.getTime() + 1) }, delivery);
    expect(await feed()).toEqual(paused);
    await serve('reminder');
    const resumed = await feed();
    expect(resumed).toEqual([expect.objectContaining({ kind: 'resume' }), ...paused]);
    const task = await insertCrewTask(db, board, 'Read reminder health');
    const linked = await linkIssueTask(db, captain, {
        ...ref,
        expectedVersion: started.issue.version,
        taskId: task.taskId,
    });
    await updateIssue(db, captain, {
        ...ref,
        expectedVersion: linked.issue.version,
        patch: { state: 'done' },
    });
    const finished = await feed();
    expect(finished.slice(0, 2)).toMatchObject([
        { kind: 'move', to: 'done' },
        { kind: 'link', task: { title: 'Read reminder health' } },
    ]);
    expect(finished.slice(2)).toEqual(resumed);
    expect(new Set(finished.map((row) => row.id)).size).toBe(finished.length);
    expect((await getIssueDetail(db, member, ref)).pilot?.waiting).toBeNull();
});

test('rescheduling keeps both pauses and only a delivered dependency wake resumes work', async () => {
    const { db } = connection;
    const board = await seedTaskBoard(db);
    const { agentId, serverId, userId, captainChatId } = board.seed;
    const owner = { kind: 'captain', agentId } as const;
    const member = { kind: 'user', userId } as const;
    const { delivery } = offlineDelivery(db, board.seed);
    await deliverHuman(db, delivery, board.seed, { chatId: captainChatId });
    const { issue } = await assignNewIssue(db, board, 'Review the import');
    const { issue: dependency } = await assignNewIssue(db, board, 'Run the import');
    const wait = { issueId: issue.id, serverId, owner, dependencyIssueId: dependency.id };
    const feed = async () =>
        (await listIssueActivity(db, member, serverId)).filter((row) => row.code === issue.code);
    await setIssueWait(db, {
        ...wait,
        reason: 'Import pending',
        nextCheckAt: new Date(Date.now() + 60_000),
    });
    await setIssueWait(db, {
        ...wait,
        reason: 'Import delayed',
        nextCheckAt: new Date(Date.now() + 180_000),
    });
    const pauses = await feed();
    expect(pauses).toMatchObject([
        { kind: 'wait', reason: 'Import delayed' },
        { kind: 'wait', reason: 'Import pending' },
    ]);
    await updateIssue(db, member, {
        serverId,
        issueId: dependency.id,
        expectedVersion: dependency.version,
        patch: { state: 'done' },
    });
    expect(await feed()).toEqual(pauses);
    await db
        .update(agentInboxTable)
        .set({ servedAt: sql`clock_timestamp()`, state: 'served', runId: 'run_import' })
        .where(
            and(eq(agentInboxTable.agentId, agentId), eq(agentInboxTable.source, 'issue_event'))
        );
    expect(await feed()).toEqual([expect.objectContaining({ kind: 'resume' }), ...pauses]);
});
