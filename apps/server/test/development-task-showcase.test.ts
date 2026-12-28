import { afterAll, beforeAll, expect, test } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readExecutionToolKind, type Task } from '@haus/api';
import { clearActiveRun } from '../src/agent-delivery/store.ts';
import { seedDevelopmentServer } from '../src/development/seed-server.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { createHausClient, type HausClient } from './haus-client.ts';
import { type HausServerHarness, startHausServerHarness } from './haus-server-harness.ts';

const subject = 'user_dev_task_showcase_owner';

const titles = {
    artifacts: 'Artifacts: mock the avatar crop states',
    failed: 'Failed run: move attachments to the new bucket',
    finished: 'Finished turns: add keyboard shortcuts to the Inbox',
    live: 'Live run: keep composer drafts when switching Tasks',
    stopped: 'Stopped run: add three channel icons',
    thinking: 'Long thinking: choose the message search index',
};

let harness: HausServerHarness;
let database: HausConnection;
let owner: HausClient;
let serverId: string;
let userId: string;

beforeAll(async () => {
    harness = await startHausServerHarness();
    database = await connectHausDatabase(harness.databaseUrl);
    harness.humans.setVerifiedEmails(subject, ['dev@haus.test']);
    owner = createHausClient(harness, await harness.humans.mintSessionToken(subject));
    userId = harness.humans.userIdForSubject(subject);
    serverId = (await seedDevelopmentServer(database.db, userId)).id;
});

afterAll(async () => {
    owner.close();
    await database?.close();
    await harness?.close();
});

test('the live Task is mid-run with a running command in its journal', async () => {
    const task = await showcaseTask(titles.live);
    const detail = await owner.trpc.task.get.query({ serverId, taskId: task.id });
    expect(task.activity).toBe('working');
    expect(detail.activeRunId).not.toBeNull();
    const journal = await owner.trpc.agent.executionJournal.query({
        agentId: task.agentId ?? '',
        runId: detail.activeRunId ?? '',
        serverId,
    });
    expect(journal.status).toBe('available');
    const tools = journal.status === 'available' ? journal.journal.tools : [];
    expect(tools.map((tool) => tool.status)).toContain('running');
    expect(
        tools.filter((tool) => readExecutionToolKind(tool.toolName, tool.input) === 'file-read')
    ).toHaveLength(3);
});

test('settled Tasks carry their turns, outlines, and replies', async () => {
    const finished = await turnsOf(titles.finished);
    expect(finished.map((turn) => turn.status)).toEqual(['completed', 'completed', 'completed']);
    const task = await showcaseTask(titles.finished);
    const outlines = await owner.trpc.agent.executionOutlines.query({
        agentId: task.agentId ?? '',
        runIds: finished.map((turn) => turn.runId),
        serverId,
    });
    expect(outlines.outlines.every((entry) => entry.status === 'available')).toBe(true);
    const steps = outlines.outlines.flatMap((entry) =>
        entry.status === 'available' ? entry.outline.steps : []
    );
    expect(new Set(steps.map((step) => step.toolKind ?? step.kind))).toEqual(
        new Set(['reasoning', 'file-read', 'search', 'web', 'shell', 'file-edit', 'subagent'])
    );
    const replies = await harness.sql`
        select run_id from chat_messages where chat_id = ${task.chatId} and run_id is not null
    `;
    expect(new Set(replies.map((row) => row.run_id))).toEqual(
        new Set(finished.map((turn) => turn.runId))
    );
    expect((await turnsOf(titles.thinking)).map((turn) => turn.status)).toEqual(['completed']);
});

test('the failed and stopped Tasks keep their outcomes', async () => {
    const failed = await showcaseTask(titles.failed);
    expect(failed.activity).toBe('failed');
    expect((await turnsOf(titles.failed)).map((turn) => [turn.status, turn.failureKind])).toEqual([
        ['completed', null],
        ['failed', 'transport'],
    ]);
    expect((await turnsOf(titles.stopped)).map((turn) => turn.status)).toEqual([
        'completed',
        'interrupted',
    ]);
});

test('pull requests show every state across the Tasks', async () => {
    const readings = await Promise.all(
        [titles.finished, titles.failed, titles.stopped, titles.artifacts].map(async (title) => {
            const task = await showcaseTask(title);
            const detail = await owner.trpc.task.get.query({ serverId, taskId: task.id });
            return detail.pullRequests.map((pull) => [pull.state, pull.checks, pull.review]);
        })
    );
    expect(readings).toEqual([
        [['merged', 'passing', 'approved']],
        [['open', 'failing', 'none']],
        [['closed', 'passing', 'none']],
        [['open', 'passing', 'approved']],
    ]);
    const artifacts = await showcaseTask(titles.artifacts);
    const images = await harness.sql`
        select filename from attachments where chat_id = ${artifacts.chatId}
    `;
    expect(images.map((row) => row.filename)).toEqual(['sample-avatar.png']);
});

test('one Task is ready to review with its change size, and settled Tasks show their context', async () => {
    const active = await owner.trpc.task.listActive.query({ serverId });
    const ready = active.find((task) => task.title === titles.artifacts);
    expect(ready?.activity).toBe('idle');
    expect(ready?.pullStatuses).toMatchObject([
        { additions: 38, checks: 'passing', deletions: 12, number: 524, state: 'open' },
    ]);
    for (const title of [titles.finished, titles.artifacts]) {
        const agentId = (await showcaseTask(title)).agentId ?? '';
        const { snapshot } = await owner.trpc.agent.context.query({ agentId, serverId });
        expect(snapshot?.sections.map((section) => section.id)).toContain('conversation');
        expect(snapshot?.usedTokens).toBeLessThan(snapshot?.compactAtTokens ?? 0);
    }
});

test('the showcase wakes no Agent and seeding again adds nothing', async () => {
    const tasks = await Promise.all(Object.values(titles).map(showcaseTask));
    const agentIds = tasks.map((task) => task.agentId ?? '');
    expect(
        await harness.sql`select id from agent_inbox where agent_id in ${harness.sql(agentIds)}`
    ).toHaveLength(0);
    const live = await showcaseTask(titles.live);
    const before = await owner.trpc.task.get.query({ serverId, taskId: live.id });
    const turnsBefore = await harness.sql`select id from agent_turns where server_id = ${serverId}`;
    await seedDevelopmentServer(database.db, userId);
    const after = await owner.trpc.task.get.query({ serverId, taskId: live.id });
    expect(after.activeRunId).toBe(before.activeRunId);
    expect(
        await harness.sql`select id from agent_turns where server_id = ${serverId}`
    ).toHaveLength(turnsBefore.length);
    expect(
        await harness.sql`select id from tasks where title in ${harness.sql(Object.values(titles))}`
    ).toHaveLength(6);
});

test('the finished Task has two repos open on its Computer, one without a branch', async () => {
    const computerDataRoot = await mkdtemp(join(tmpdir(), 'haus-showcase-'));
    try {
        await seedDevelopmentServer(database.db, userId, { computerDataRoot });
        await seedDevelopmentServer(database.db, userId, { computerDataRoot });
        const { agentId } = await showcaseTask(titles.finished);
        const branches = ['zknicker/haus', 'zknicker/haus-docs'].map((repo) => {
            const cwd = join(
                computerDataRoot,
                'servers',
                serverId,
                'worktrees',
                agentId ?? '',
                repo
            );
            const result = Bun.spawnSync(['git', 'branch', '--show-current'], { cwd });
            return [result.exitCode, result.stdout.toString().trim()];
        });
        expect(branches).toEqual([
            [0, 'haus/inbox-shortcuts'],
            [0, ''],
        ]);
    } finally {
        await rm(computerDataRoot, { force: true, recursive: true });
    }
});

test('a cleared live run starts again on the next bootstrap', async () => {
    const live = await showcaseTask(titles.live);
    const before = await owner.trpc.task.get.query({ serverId, taskId: live.id });
    await clearActiveRun(database.db, live.agentId ?? '');
    await seedDevelopmentServer(database.db, userId);
    const after = await owner.trpc.task.get.query({ serverId, taskId: live.id });
    expect(after.activeRunId).not.toBeNull();
    expect(after.activeRunId).not.toBe(before.activeRunId);
    const journals = await harness.sql`
        select run_id from agent_execution_journals where agent_id = ${live.agentId}
    `;
    expect(journals.map((row) => row.run_id)).toEqual([after.activeRunId]);
});

async function showcaseTask(title: string) {
    const tasks: Task[] = await owner.trpc.task.list.query({ serverId });
    const task = tasks.find((candidate) => candidate.title === title);
    if (!task) {
        throw new Error(`The showcase seeded no Task titled ${title}.`);
    }
    return task;
}

async function turnsOf(title: string) {
    const task = await showcaseTask(title);
    const turns = await owner.trpc.agent.turns.query({
        agentId: task.agentId ?? '',
        limit: 10,
        serverId,
    });
    return [...turns].reverse();
}
