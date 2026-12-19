import { afterAll, beforeAll, expect, test } from 'bun:test';
import { and, eq } from 'drizzle-orm';
import { ensureDeliveryState } from '../src/agent-delivery/store.ts';
import { createCaptainChat } from '../src/chats/captain-chat.ts';
import type { ResolvedRunner } from '../src/computers/runner-credentials.ts';
import { ensureForgeWaitDecision } from '../src/development/seed-forge-pilot-wait.ts';
import { writeAgentIssueWait } from '../src/issues/agent-issue-wait.ts';
import { forgePilotAgentId } from '../src/issues/forge-pilot-config.ts';
import { createIssue } from '../src/issues/issue-create.ts';
import { getIssueDetail, listIssues } from '../src/issues/issue-list.ts';
import { readIssue } from '../src/issues/issue-read.ts';
import { updateIssue } from '../src/issues/issue-update.ts';
import { clearIssueWait } from '../src/issues/issue-waits.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import {
    agentInboxTable,
    agentsTable,
    chatMessagesTable,
    chatsTable,
    issueWaitsTable,
    reminderAgentAttentionTable,
    reminderFiresTable,
    remindersTable,
} from '../src/postgres/schema.ts';
import { tickReminders } from '../src/reminders/scheduler.ts';
import { offlineDelivery, deliverHuman } from './agent-inbox-harness.ts';
import { seedTaskBoard, type TaskBoard } from './issue-delivery.fixture.ts';
import { startMigratedDatabase, type TestDatabase } from './postgres-cluster.ts';

let cluster: TestDatabase;
let connection: HausConnection;
let board: TaskBoard;
let forgeChatId: string;
let forgeRunner: ResolvedRunner;
let forgeDelivery: ReturnType<typeof offlineDelivery>;

beforeAll(async () => {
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
    forgeChatId = await createCaptainChat(connection.db, {
        agentId: forgePilotAgentId,
        ownerUserId: null,
        serverId: board.seed.serverId,
    });
    await ensureDeliveryState(connection.db, {
        agentId: forgePilotAgentId,
        serverId: board.seed.serverId,
    });
    const forgeSeed = { ...board.seed, agentId: forgePilotAgentId, captainChatId: forgeChatId };
    forgeDelivery = offlineDelivery(connection.db, forgeSeed);
    const anchorId = await deliverHuman(connection.db, forgeDelivery.delivery, forgeSeed, {
        chatId: forgeChatId,
        content: 'Forge wait-path anchor',
    });
    const [anchor] = await connection.db
        .select({ sequence: chatMessagesTable.sequence })
        .from(chatMessagesTable)
        .where(eq(chatMessagesTable.id, anchorId));
    if (!anchor) {
        throw new Error('Missing test anchor');
    }
    await connection.db
        .update(chatsTable)
        .set({ lastMessageSequence: anchor.sequence })
        .where(eq(chatsTable.id, forgeChatId));
    forgeRunner = {
        agentId: forgePilotAgentId,
        capabilities: [],
        chatId: forgeChatId,
        computerId: board.seed.computerId,
        runId: 'run_wait_path',
        runnerId: 'rnr_wait_path',
        serverId: board.seed.serverId,
    };
});

afterAll(async () => {
    await connection?.close();
    await cluster?.stop();
});

test('Captain wait writes one hosted wake, clears it, and wakes once on dependency resolution', async () => {
    const dependency = await createIssue(
        connection.db,
        { kind: 'user', userId: board.seed.userId },
        {
            projectId: board.seed.channelId,
            serverId: board.seed.serverId,
            title: 'Connector dependency',
        }
    );
    const waiting = await createIssue(
        connection.db,
        { kind: 'user', userId: board.seed.userId },
        {
            assignee: { agentId: forgePilotAgentId, kind: 'captain' },
            projectId: board.seed.channelId,
            serverId: board.seed.serverId,
            title: 'Wait for connector dependency',
        }
    );
    const nextCheckAt = new Date(Date.now() + 60 * 60 * 1000);
    const input = {
        code: waiting.issue.code,
        dependency: dependency.issue.code,
        nextCheckAt: nextCheckAt.toISOString(),
        reason: 'Waiting for the connector dependency to settle.',
    } as const;

    await writeAgentIssueWait(connection.db, forgeRunner, input);
    await writeAgentIssueWait(connection.db, forgeRunner, input);

    const waits = await connection.db
        .select()
        .from(issueWaitsTable)
        .where(
            and(
                eq(issueWaitsTable.serverId, board.seed.serverId),
                eq(issueWaitsTable.issueId, waiting.issue.id)
            )
        );
    const reminders = await connection.db
        .select()
        .from(remindersTable)
        .where(eq(remindersTable.serverId, board.seed.serverId));
    const { userId, serverId } = board.seed;
    const listed = async () => {
        const items = await listIssues(connection.db, { kind: 'user', userId }, { serverId });
        return items.find((item) => item.id === waiting.issue.id);
    };
    expect(await listed()).toMatchObject({
        state: { id: 'todo' },
        waiting: { reason: input.reason, nextCheckAt: input.nextCheckAt },
    });
    expect(waits).toHaveLength(1);
    expect(reminders).toHaveLength(1);
    expect(reminders[0]).toMatchObject({
        status: 'scheduled',
        title: `${waiting.issue.code} wait review`,
    });

    await tickReminders(
        connection.db,
        { now: () => new Date(nextCheckAt.getTime() + 1) },
        forgeDelivery.delivery
    );
    expect(
        await connection.db
            .select()
            .from(reminderFiresTable)
            .where(eq(reminderFiresTable.reminderId, reminders[0]?.id ?? ''))
    ).toHaveLength(1);
    expect(
        await connection.db
            .select({ id: agentInboxTable.id })
            .from(agentInboxTable)
            .where(
                and(
                    eq(agentInboxTable.agentId, forgePilotAgentId),
                    eq(agentInboxTable.source, 'reminder')
                )
            )
    ).toHaveLength(1);

    await clearIssueWait(connection.db, {
        issueId: waiting.issue.id,
        serverId: board.seed.serverId,
    });
    expect(await listed()).not.toHaveProperty('waiting');
    expect(
        await connection.db
            .select({ id: issueWaitsTable.issueId })
            .from(issueWaitsTable)
            .where(eq(issueWaitsTable.issueId, waiting.issue.id))
    ).toHaveLength(0);
    expect(
        await connection.db
            .select({ id: reminderAgentAttentionTable.id })
            .from(reminderAgentAttentionTable)
            .where(eq(reminderAgentAttentionTable.reminderId, reminders[0]?.id ?? ''))
    ).toHaveLength(0);
    expect(
        await connection.db
            .select({ id: agentInboxTable.id })
            .from(agentInboxTable)
            .where(
                and(
                    eq(agentInboxTable.agentId, forgePilotAgentId),
                    eq(agentInboxTable.source, 'reminder')
                )
            )
    ).toHaveLength(0);

    await writeAgentIssueWait(connection.db, forgeRunner, {
        ...input,
        nextCheckAt: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
    });
    const dependencyCurrent = await readIssue(
        connection.db,
        board.seed.serverId,
        dependency.issue.id
    );
    await updateIssue(
        connection.db,
        { kind: 'user', userId: board.seed.userId },
        {
            expectedVersion: dependencyCurrent.version,
            issueId: dependency.issue.id,
            patch: { state: 'done' },
            serverId: board.seed.serverId,
        }
    );
    await updateIssue(
        connection.db,
        { kind: 'user', userId: board.seed.userId },
        {
            expectedVersion: dependencyCurrent.version + 1,
            issueId: dependency.issue.id,
            patch: { title: 'Connector dependency resolved' },
            serverId: board.seed.serverId,
        }
    );

    expect(
        await connection.db
            .select({ id: issueWaitsTable.issueId })
            .from(issueWaitsTable)
            .where(eq(issueWaitsTable.issueId, waiting.issue.id))
    ).toHaveLength(0);
    const dependencyWakes = await connection.db
        .select({ content: agentInboxTable.content, dedupeKey: agentInboxTable.dedupeKey })
        .from(agentInboxTable)
        .where(
            and(
                eq(agentInboxTable.agentId, forgePilotAgentId),
                eq(agentInboxTable.source, 'issue_event')
            )
        );
    expect(dependencyWakes).toHaveLength(1);
    expect(JSON.parse(dependencyWakes[0]?.content ?? '{}')).toMatchObject({
        change: { dependency: dependency.issue.code, kind: 'dependency_resolved' },
        code: waiting.issue.code,
    });
    expect(dependencyWakes[0]?.dedupeKey).toContain(dependency.issue.id);
});

test('a Decision link refreshes the Inbox, stays private and disappears when parked', async () => {
    const { serverId, userId, channelId } = board.seed;
    const actor = { kind: 'user', userId } as const;
    const captain = { kind: 'captain', agentId: forgePilotAgentId } as const;
    const { issue } = await createIssue(connection.db, actor, {
        assignee: captain,
        projectId: channelId,
        serverId,
        state: 'todo',
        title: 'Approve connector reset',
    });
    const decisionId = await ensureForgeWaitDecision(connection.db, { serverId, userId });
    if (!decisionId) {
        throw new Error('Missing test Decision');
    }
    const input = {
        code: issue.code,
        decisionId,
        nextCheckAt: new Date(Date.now() + 3600000).toISOString(),
        reason: 'approval',
    };
    const written = await writeAgentIssueWait(connection.db, forgeRunner, input);
    expect(written.events[0]?.delivery.event).toMatchObject({ decisionLinkChanged: true });
    const ref = { serverId, issueId: issue.id };
    expect((await getIssueDetail(connection.db, actor, ref)).pilot?.waiting?.decisionId).toBe(
        decisionId
    );
    expect(
        (await getIssueDetail(connection.db, captain, ref)).pilot?.waiting?.decisionId
    ).toBeNull();
    const parked = await updateIssue(connection.db, actor, {
        ...ref,
        expectedVersion: issue.version,
        patch: { state: 'backlog' },
    });
    expect(parked.events[0]?.delivery.event).toMatchObject({ decisionLinkChanged: true });
    expect((await getIssueDetail(connection.db, actor, ref)).pilot?.waiting).toBeNull();
});
