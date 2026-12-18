import { afterAll, beforeAll, expect, test } from 'bun:test';
import { ensureDeliveryState } from '../src/agent-delivery/store.ts';
import { createCaptainChat } from '../src/chats/captain-chat.ts';
import type { ResolvedRunner } from '../src/computers/runner-credentials.ts';
import { writeAgentIssueWait } from '../src/issues/agent-issue-wait.ts';
import { forgePilotAgentId } from '../src/issues/forge-pilot-config.ts';
import { createIssue } from '../src/issues/issue-create.ts';
import { updateIssue } from '../src/issues/issue-update.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { agentsTable } from '../src/postgres/schema.ts';
import { offlineDelivery, deliverHuman } from './agent-inbox-harness.ts';
import { seedTaskBoard, type TaskBoard } from './issue-delivery.fixture.ts';
import { startMigratedDatabase, type TestDatabase } from './postgres-cluster.ts';

let cluster: TestDatabase;
let connection: HausConnection;
let board: TaskBoard;
let forgeRunner: ResolvedRunner;
const previousPilotFlag = process.env.HAUS_FORGE_PILOT;

beforeAll(async () => {
    process.env.HAUS_FORGE_PILOT = '1';
    cluster = await startMigratedDatabase();
    connection = await connectHausDatabase(cluster.databaseUrl);
    board = await seedTaskBoard(connection.db);
    await connection.db.insert(agentsTable).values({
        computerId: board.seed.computerId,
        desiredModelId: 'fake-model',
        desiredRuntimeId: 'codex',
        displayName: 'Forge',
        handle: `forge-${board.seed.serverId
            .slice(-8)
            .toLowerCase()
            .replaceAll(/[^a-z0-9]/gu, 'a')}`,
        homeProjectId: board.seed.channelId,
        homeTimezone: 'UTC',
        id: forgePilotAgentId,
        serverId: board.seed.serverId,
    });
    const captainChatId = await createCaptainChat(connection.db, {
        agentId: forgePilotAgentId,
        ownerUserId: null,
        serverId: board.seed.serverId,
    });
    await ensureDeliveryState(connection.db, {
        agentId: forgePilotAgentId,
        serverId: board.seed.serverId,
    });
    const forgeSeed = { ...board.seed, agentId: forgePilotAgentId, captainChatId };
    const { delivery } = offlineDelivery(connection.db, forgeSeed);
    await deliverHuman(connection.db, delivery, forgeSeed, { chatId: captainChatId });
    forgeRunner = {
        agentId: forgePilotAgentId,
        capabilities: [],
        chatId: captainChatId,
        computerId: board.seed.computerId,
        runId: 'run_wait_boundary',
        runnerId: 'rnr_wait_boundary',
        serverId: board.seed.serverId,
    };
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

test('wait writes reject disabled, reassigned, parked, closed, and resolved dependency work', async () => {
    const dependency = await createIssue(
        connection.db,
        { kind: 'user', userId: board.seed.userId },
        {
            projectId: board.seed.channelId,
            serverId: board.seed.serverId,
            state: 'done',
            title: 'Already resolved dependency',
        }
    );
    const waiting = await createIssue(
        connection.db,
        { kind: 'user', userId: board.seed.userId },
        {
            assignee: { agentId: forgePilotAgentId, kind: 'captain' },
            projectId: board.seed.channelId,
            serverId: board.seed.serverId,
            title: 'Wait authorization checks',
        }
    );
    const waitInput = {
        code: waiting.issue.code,
        dependency: dependency.issue.code,
        nextCheckAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        reason: 'Checking wait authorization.',
    } as const;

    process.env.HAUS_FORGE_PILOT = `${forgePilotAgentId}:${dependency.issue.id}`;
    await expect(writeAgentIssueWait(connection.db, forgeRunner, waitInput)).rejects.toThrow(
        'enabled pilot Captain'
    );
    process.env.HAUS_FORGE_PILOT = '0';
    await expect(writeAgentIssueWait(connection.db, forgeRunner, waitInput)).rejects.toThrow(
        'enabled pilot Captain'
    );
    process.env.HAUS_FORGE_PILOT = '1';

    await expect(writeAgentIssueWait(connection.db, forgeRunner, waitInput)).rejects.toThrow(
        'already resolved'
    );
    await updateIssue(
        connection.db,
        { kind: 'user', userId: board.seed.userId },
        {
            expectedVersion: waiting.issue.version,
            issueId: waiting.issue.id,
            patch: { assignee: { kind: 'user', userId: board.seed.userId } },
            serverId: board.seed.serverId,
        }
    );
    await expect(writeAgentIssueWait(connection.db, forgeRunner, waitInput)).rejects.toThrow(
        'enabled pilot Captain'
    );

    const parked = await createIssue(
        connection.db,
        { kind: 'user', userId: board.seed.userId },
        {
            assignee: { agentId: forgePilotAgentId, kind: 'captain' },
            projectId: board.seed.channelId,
            serverId: board.seed.serverId,
            state: 'backlog',
            title: 'Parked wait check',
        }
    );
    await expect(
        writeAgentIssueWait(connection.db, forgeRunner, {
            ...waitInput,
            code: parked.issue.code,
            dependency: null,
        })
    ).rejects.toThrow('parked or closed');

    const closed = await createIssue(
        connection.db,
        { kind: 'user', userId: board.seed.userId },
        {
            assignee: { agentId: forgePilotAgentId, kind: 'captain' },
            projectId: board.seed.channelId,
            serverId: board.seed.serverId,
            state: 'canceled',
            title: 'Closed wait check',
        }
    );
    await expect(
        writeAgentIssueWait(connection.db, forgeRunner, {
            ...waitInput,
            code: closed.issue.code,
            dependency: null,
        })
    ).rejects.toThrow('parked or closed');
});
