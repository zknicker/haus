import { afterAll, beforeAll, expect, test } from 'bun:test';
import { addIssueComment } from '../src/issues/issue-comments.ts';
import { createIssue } from '../src/issues/issue-create.ts';
import { decodeIssueEvent } from '../src/issues/issue-inbox.ts';
import { updateIssue } from '../src/issues/issue-update.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import {
    addPeerAgent,
    insertCrewTask,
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

test('a change by a Captain’s own crew Task queues nothing for that Captain, though it subscribes', async () => {
    const board = await seedTaskBoard(connection.db);
    const { seed } = board;
    const captain = { agentId: seed.agentId, kind: 'captain' } as const;
    const peerId = await addPeerAgent(connection.db, seed);
    const filed = await createIssue(connection.db, captain, {
        assignee: { agentId: peerId, kind: 'captain' },
        projectId: board.projectId,
        serverId: seed.serverId,
        title: 'Crew work',
    });
    const crew = await insertCrewTask(connection.db, board, 'Crew on it');
    const crewActor = { kind: 'task', taskId: crew.taskId } as const;

    await addIssueComment(connection.db, crewActor, {
        body: 'Started.',
        issueId: filed.issue.id,
        serverId: seed.serverId,
    });
    await updateIssue(connection.db, crewActor, {
        expectedVersion: filed.issue.version,
        issueId: filed.issue.id,
        patch: { state: 'in_progress' },
        serverId: seed.serverId,
    });

    expect(await issueInboxRows(connection.db, seed.agentId)).toEqual([]);
    expect(await issueInboxRows(connection.db, crew.agentId)).toEqual([]);
    const peerRows = await issueInboxRows(connection.db, peerId);
    expect(peerRows.map((row) => row.source)).toEqual([
        'issue_assignment',
        'issue_event',
        'issue_event',
    ]);
});

test('a subscriber hears an agent’s change as agent-caused, and a person’s state change too', async () => {
    const board = await seedTaskBoard(connection.db);
    const { seed } = board;
    const peerId = await addPeerAgent(connection.db, seed);
    const peer = { agentId: peerId, kind: 'captain' } as const;
    const filed = await createIssue(connection.db, peer, {
        projectId: board.projectId,
        serverId: seed.serverId,
        title: 'Filed by the peer',
    });

    await addIssueComment(
        connection.db,
        { agentId: seed.agentId, kind: 'captain' },
        {
            body: 'Looking.',
            issueId: filed.issue.id,
            serverId: seed.serverId,
        }
    );
    await updateIssue(
        connection.db,
        { kind: 'user', userId: seed.userId },
        {
            expectedVersion: filed.issue.version,
            issueId: filed.issue.id,
            patch: { state: 'canceled' },
            serverId: seed.serverId,
        }
    );

    const events = (await issueInboxRows(connection.db, peerId)).map((row) =>
        decodeIssueEvent(row.content)
    );
    expect(events.map((event) => [event.change.kind, event.byAgent])).toEqual([
        ['commented', true],
        ['state_changed', false],
    ]);
    expect(await issueInboxRows(connection.db, seed.agentId)).toHaveLength(1);
});
