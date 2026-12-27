import { afterAll, beforeAll, expect, test } from 'bun:test';
import { requeueInboxItemsForRun } from '../src/agent-delivery/inbox-store.ts';
import { createIssue } from '../src/issues/issue-create.ts';
import { updateIssue } from '../src/issues/issue-update.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { readRunnerSessionPolicy } from '../src/server-agents/agent-session-policy.ts';
import { offlineDelivery } from './agent-inbox-harness.ts';
import {
    assignNewIssue,
    insertCrewTask,
    insertTaskPlace,
    issueInboxRows,
    seedTaskBoard,
} from './issue-delivery.fixture.ts';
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

test('moving an Issue to Backlog, Done or Canceled retires its queued assignment', async () => {
    const board = await seedTaskBoard(connection.db);
    const { seed } = board;
    const person = { kind: 'user', userId: seed.userId } as const;
    for (const state of ['backlog', 'done', 'canceled'] as const) {
        const filed = await assignNewIssue(connection.db, board, `Parked in ${state}`);
        await updateIssue(connection.db, person, {
            expectedVersion: filed.issue.version,
            issueId: filed.issue.id,
            patch: { state },
            serverId: seed.serverId,
        });
    }

    expect(
        (await issueInboxRows(connection.db, seed.agentId)).filter(
            (row) => row.source === 'issue_assignment'
        )
    ).toEqual([]);
});

test('a Captain assigning an Issue to a Task it started does not wake itself', async () => {
    const board = await seedTaskBoard(connection.db);
    const { seed } = board;
    const taskId = await insertTaskPlace(connection.db, board, 'Crew', { agentId: seed.agentId });
    const filed = await createIssue(
        connection.db,
        { agentId: seed.agentId, kind: 'captain' },
        {
            assignee: { kind: 'task', taskId },
            projectId: board.projectId,
            serverId: seed.serverId,
            title: 'Self-staffed',
        }
    );

    expect(filed.agentWakes).toEqual([]);
    expect(await issueInboxRows(connection.db, seed.agentId)).toEqual([]);
});

test('recovery after delegation leaves only the crew with the assignment and scope', async () => {
    const { db } = connection;
    const board = await seedTaskBoard(db);
    const { agentId, serverId } = board.seed;
    const { issue } = await assignNewIssue(db, board, 'Investigate import failures');
    const original = await offlineDelivery(db, board.seed).wake();
    expect(original?.issueAssignments?.[0]?.code).toBe(issue.code);
    const crew = await insertCrewTask(db, board, issue.title);
    const description = 'Retries should keep newer updates.';
    await updateIssue(
        db,
        { agentId, kind: 'captain' },
        {
            expectedVersion: issue.version,
            issueId: issue.id,
            patch: { assignee: { kind: 'task', taskId: crew.taskId }, description },
            serverId,
        }
    );
    await requeueInboxItemsForRun(db, { agentId, runId: original?.runId ?? '' });
    expect(await issueInboxRows(db, agentId)).toEqual([]);

    const start = await offlineDelivery(db, { ...board.seed, agentId: crew.agentId }).wake();
    expect(start?.issueAssignments?.map((item) => item.code)).toEqual([issue.code]);
    const policy = await readRunnerSessionPolicy(db, { agentId: crew.agentId, serverId });
    expect(policy.task?.issues).toEqual([{ code: issue.code, title: issue.title, description }]);
    await requeueInboxItemsForRun(db, { agentId: crew.agentId, runId: start?.runId ?? '' });
    expect(await issueInboxRows(db, crew.agentId)).toMatchObject([
        { state: 'queued', source: 'issue_assignment' },
    ]);
});
