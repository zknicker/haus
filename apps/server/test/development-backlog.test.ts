import { afterAll, beforeAll, expect, test } from 'bun:test';
import { issueStates } from '@haus/api';
import { seedDevelopmentServer } from '../src/development/seed-server.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { createHausClient, type HausClient } from './haus-client.ts';
import { type HausServerHarness, startHausServerHarness } from './haus-server-harness.ts';

const subject = 'user_dev_backlog_owner';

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

test('the demo backlog fills every Issue state with assignees of every kind', async () => {
    const issues = await owner.trpc.issue.list.query({ serverId });
    expect(issues.length).toBeGreaterThanOrEqual(20);
    expect(new Set(issues.map((issue) => issue.state.id))).toEqual(new Set(issueStates));
    expect(new Set(issues.flatMap((issue) => issue.assignee?.kind ?? []))).toEqual(
        new Set(['user', 'captain', 'task'])
    );
    expect(issues.every((issue) => issue.code.startsWith('GEN-'))).toBe(true);
    expect(issues.filter((issue) => issue.dueOn !== null).length).toBeGreaterThan(2);
    expect(issues.filter((issue) => issue.labelIds.length > 0).length).toBeGreaterThan(15);
    const labels = await owner.trpc.taskLabel.list.query({ serverId });
    expect(labels.find((label) => label.name === 'Bug')?.color).toBe('red');
});

test('the avatar Issue holds its sub-issues, discussion, and activity', async () => {
    const issues = await owner.trpc.issue.list.query({ serverId });
    const parent = issues.find((issue) => issue.title === 'Ship avatar uploads end to end');
    const detail = await owner.trpc.issue.get.query({ issueId: parent?.id ?? '', serverId });
    expect(detail.subIssues).toHaveLength(3);
    expect(detail.issue.closedSubIssueCount).toBe(1);
    expect(detail.comments).toHaveLength(2);
    expect(detail.events.length).toBeGreaterThan(4);
    expect(detail.issue.taskIds).toHaveLength(1);
});

test('the backlog wakes no Agent and adds Tasks with their own models', async () => {
    const wakes = await harness.sql`
        select id from agent_inbox
        where server_id = ${serverId} and source in ('issue_assignment', 'issue_event')
    `;
    expect(wakes).toHaveLength(0);
    const active = await owner.trpc.task.list.query({ serverId });
    const archived = await owner.trpc.task.list.query({ archived: true, serverId });
    expect(active.map((task) => task.title)).toContain('Draft the 31.15 release notes');
    expect(archived.map((task) => task.title)).toEqual(
        expect.arrayContaining([
            'Keep the Issues board scroll position on refresh',
            'Move Reminders onto the new scheduler',
        ])
    );
    const models =
        await harness.sql`select distinct model from tasks where server_id = ${serverId}`;
    expect(models.map((row) => row.model)).toEqual(
        expect.arrayContaining(['gpt-5.6-sol', 'gpt-5.6-terra'])
    );
});

test('seeding again adds nothing', async () => {
    const before = await owner.trpc.issue.list.query({ serverId });
    const tasksBefore = await harness.sql`select id from tasks where server_id = ${serverId}`;
    await seedDevelopmentServer(database.db, userId);
    expect(await owner.trpc.issue.list.query({ serverId })).toHaveLength(before.length);
    expect(await harness.sql`select id from tasks where server_id = ${serverId}`).toHaveLength(
        tasksBefore.length
    );
});
