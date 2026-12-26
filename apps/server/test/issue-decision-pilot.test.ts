import { afterAll, beforeAll, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { readAgentHistory } from '../src/agent-api/message-history.ts';
import type { ResolvedRunner } from '../src/computers/runner-credentials.ts';
import { answerDecision } from '../src/decisions/answer-decision.ts';
import { createDecision } from '../src/decisions/create-decision.ts';
import { listOpenDecisions } from '../src/decisions/list-open-decisions.ts';
import { withdrawDecision } from '../src/decisions/withdraw-decision.ts';
import { writeAgentIssueWait } from '../src/issues/agent-issue-wait.ts';
import { forgePilotAgentId } from '../src/issues/forge-pilot-config.ts';
import { listIssueActivity } from '../src/issues/issue-activity.ts';
import { getIssueDetail } from '../src/issues/issue-list.ts';
import { updateIssue } from '../src/issues/issue-update.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import {
    agentInboxTable,
    channelMembersTable,
    chatMessagesTable,
    decisionsTable,
    issueWaitsTable,
    remindersTable,
    tasksTable,
} from '../src/postgres/schema.ts';
import { offlineDelivery } from './agent-inbox-harness.ts';
import { createForgeBoard, forgeIssue } from './forge-pilot.fixture.ts';
import { insertCrewTask, type TaskBoard } from './issue-delivery.fixture.ts';
import { startMigratedDatabase, type TestDatabase } from './postgres-cluster.ts';

let cluster: TestDatabase;
let connection: HausConnection;
let board: TaskBoard;
let runner: ResolvedRunner;
let offline: ReturnType<typeof offlineDelivery>;

beforeAll(async () => {
    cluster = await startMigratedDatabase();
    connection = await connectHausDatabase(cluster.databaseUrl);
    board = await createForgeBoard(connection);
    const { serverId, channelId, computerId } = board.seed;
    await connection.db.insert(channelMembersTable).values([
        { chatId: channelId, serverId, userId: board.seed.userId },
        { agentId: forgePilotAgentId, chatId: channelId, serverId },
    ]);
    runner = {
        serverId,
        chatId: channelId,
        agentId: forgePilotAgentId,
        computerId,
        capabilities: [],
        runId: 'run_testpilot',
        runnerId: 'rnr_testpilot',
    };
    offline = offlineDelivery(connection.db, { ...board.seed, agentId: forgePilotAgentId });
});
afterAll(async () => {
    await connection?.close();
    await cluster?.stop();
});
function ask(issueCode: string) {
    return {
        issueCode,
        attachmentIds: [],
        addresseeHandle: board.seed.humanHandle,
        nonce: createOpaqueId('nonce'),
        question: 'Reset the connector?',
        options: ['Wait for sync', 'Reset now'],
        recommendedIndex: 0,
        evidence: 'Resetting now would interrupt the sync.',
        target: '#product',
    };
}
async function readWait(issueId: string) {
    const [wait] = await connection.db
        .select()
        .from(issueWaitsTable)
        .where(eq(issueWaitsTable.issueId, issueId));
    return wait;
}
test('one ask creates one linked wait and one review, and answering clears both', async () => {
    const { db } = connection;
    const { serverId, userId } = board.seed;
    const issue = await forgeIssue(connection, board, 'Approval', 'urgent');
    const input = ask(issue.code);
    const { receipt } = await createDecision(db, runner, input, offline.delivery);
    const replay = await createDecision(db, runner, input, offline.delivery);
    expect(replay.receipt.idempotent).toBe(true);
    expect(replay.receipt.decision.id).toBe(receipt.decision.id);
    await expect(
        createDecision(db, runner, { ...input, issueCode: 'OTHER-77' }, offline.delivery)
    ).rejects.toThrow('nonce');
    await expect(createDecision(db, runner, ask(issue.code), offline.delivery)).rejects.toThrow(
        'already awaits'
    );
    expect(
        await db
            .select()
            .from(decisionsTable)
            .where(eq(decisionsTable.chatId, board.seed.channelId))
    ).toHaveLength(1);
    const wait = await readWait(issue.id);
    expect(wait?.decisionId).toBe(receipt.decision.id);
    expect(wait?.nextCheckAt.getTime()).toBe(Date.parse(receipt.decision.createdAt) + 86400000);
    const [card] = await listOpenDecisions(db, { id: userId }, { serverId });
    expect(card?.source.issueCode).toBe(issue.code);
    expect(card?.decision.question).toBe(input.question);
    const reminderId = wait?.reminderId;
    if (!reminderId) {
        throw new Error('Missing review');
    }
    const reminder = async () =>
        await db.select().from(remindersTable).where(eq(remindersTable.id, reminderId));
    expect(await reminder()).toMatchObject([
        { anchorMessageId: receipt.messageId, status: 'scheduled' },
    ]);
    const answer = await answerDecision(
        db,
        { id: userId },
        {
            answer: { kind: 'option', optionIndex: 0 },
            decisionId: receipt.decision.id,
            serverId,
            nonce: createOpaqueId('nonce'),
        },
        offline.delivery
    );
    expect(await readWait(issue.id)).toBeUndefined();
    expect(await reminder()).toMatchObject([{ status: 'canceled' }]);
    const activity = () => listIssueActivity(db, { kind: 'user', userId }, serverId);
    expect(await activity()).toMatchObject([{ kind: 'wait', code: issue.code }]);
    await db
        .update(agentInboxTable)
        .set({ servedAt: new Date(), state: 'served', runId: runner.runId })
        .where(eq(agentInboxTable.dedupeKey, answer.receipt.message.id));
    expect(await activity()).toMatchObject([
        { kind: 'resume', code: issue.code },
        { kind: 'wait', code: issue.code },
    ]);
    await createDecision(db, runner, input, offline.delivery);
    expect(await readWait(issue.id)).toBeUndefined();
});

test('a failed linked ask leaves no public question or Decision behind', async () => {
    const { db } = connection;
    const issue = await forgeIssue(connection, board, 'Parked approval', 'low', 'backlog');
    const input = ask(issue.code);
    await readAgentHistory(db, runner, { target: input.target, limit: 20 });
    const before = await db.select().from(decisionsTable);
    await expect(createDecision(db, runner, input, offline.delivery)).rejects.toThrow('parked');
    expect(
        await db.select().from(chatMessagesTable).where(eq(chatMessagesTable.nonce, input.nonce))
    ).toHaveLength(0);
    expect(await db.select().from(decisionsTable)).toHaveLength(before.length);
    expect(await readWait(issue.id)).toBeUndefined();
});

test('the assigned crew asks in its own Task and can reschedule by Message ID or withdraw', async () => {
    const { db } = connection;
    const { serverId, userId } = board.seed;
    const issue = await forgeIssue(connection, board, 'Crew approval', 'high');
    const crew = await insertCrewTask(
        db,
        { ...board, seed: { ...board.seed, agentId: forgePilotAgentId } },
        'Check sync'
    );
    const [task] = await db.select().from(tasksTable).where(eq(tasksTable.id, crew.taskId));
    if (!task) {
        throw new Error('No crew Task');
    }
    await updateIssue(
        db,
        { kind: 'captain', agentId: forgePilotAgentId },
        {
            serverId,
            issueId: issue.id,
            expectedVersion: issue.version,
            patch: { state: 'in_progress', assignee: { kind: 'task', taskId: crew.taskId } },
        }
    );
    const worker = { ...runner, agentId: crew.agentId, chatId: crew.chatId };
    const nextCheckAt = new Date(Date.now() + 3600000).toISOString();
    const input = { ...ask(issue.code), nextCheckAt, target: `task:${task.shortId}` };
    const { receipt } = await createDecision(db, worker, input, offline.delivery);
    const detail = await getIssueDetail(
        db,
        { kind: 'user', userId },
        { serverId, issueId: issue.id }
    );
    expect(detail.pilot?.waiting).toMatchObject({
        decisionId: receipt.decision.id,
        owner: { kind: 'task', taskId: crew.taskId },
        nextCheckAt,
    });
    const waitInput = {
        code: issue.code,
        nextCheckAt: new Date(Date.now() + 7200000).toISOString(),
        decisionId: receipt.messageId,
        reason: 'approval',
    };
    await expect(writeAgentIssueWait(db, runner, waitInput)).rejects.toThrow('assigned');
    await expect(
        writeAgentIssueWait(db, { ...worker, agentId: board.seed.agentId }, waitInput)
    ).rejects.toThrow('assigned');
    await writeAgentIssueWait(db, worker, waitInput);
    expect((await readWait(issue.id))?.decisionId).toBe(receipt.decision.id);
    const reminderId = (await readWait(issue.id))?.reminderId;
    if (!reminderId) {
        throw new Error('Missing review');
    }
    await withdrawDecision(db, worker, receipt.messageId);
    expect(await readWait(issue.id)).toBeUndefined();
    expect(
        await db.select().from(remindersTable).where(eq(remindersTable.id, reminderId))
    ).toMatchObject([{ ownerAgentId: crew.agentId, status: 'canceled' }]);
});
