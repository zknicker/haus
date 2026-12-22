import { afterAll, beforeAll, beforeEach, expect, test } from 'bun:test';
import { taskUpdatedTopic } from '../src/realtime/topics.ts';
import { createFakeGithub } from './github-fake.ts';
import { type GithubTriggerWorld, seedGithubTriggerWorld } from './github-trigger-seed.ts';
import { createHausClient } from './haus-client.ts';
import { type HausServerHarness, startHausServerHarness } from './haus-server-harness.ts';
import {
    answerPullRequestPage,
    type GithubPagePull,
    openGithubPull,
    pageHeadSha,
    signedImage,
} from './pull-request-page-github.ts';
import { captureTopic } from './realtime-capture.ts';
import { startTestTask, type TestTask } from './task-place.fixture.ts';

let harness: HausServerHarness;
let pull: GithubPagePull;
let task: TestTask;
let world: GithubTriggerWorld;

beforeAll(async () => {
    const fake = await createFakeGithub();
    harness = await startHausServerHarness({
        githubApp: {
            ...fake.app,
            transport: {
                fetch: ((input: RequestInfo | URL, init?: RequestInit) =>
                    answerPullRequestPage(pull, new Request(input, init))) as typeof fetch,
            },
        },
    });
    world = await seedGithubTriggerWorld(harness, 'pull-request-page');
    task = await startTestTask(harness, world.owner, {
        channelId: world.channelId,
        serverId: world.serverId,
        title: 'Fix the flaky login test',
    });
});

beforeEach(async () => {
    pull = openGithubPull();
    await harness.sql`delete from task_pull_requests`;
    await harness.sql`delete from pull_request_readings`;
    await harness.sql`
        insert into pull_request_readings (server_id, repository, number, url, state, additions,
            changed_files, deletions, source, observed_at, head_sha, deployments)
        values (${world.serverId}, 'acme/api', 1423, 'https://github.com/acme/api/pull/1423',
            'open', 4, 1, 2, 'github', now(), ${pageHeadSha}, ${{
                Preview: {
                    failed: false,
                    id: 2,
                    sha: pageHeadSha,
                    url: 'https://preview.example.com',
                },
                Staging: { failed: false, id: 5, sha: 'f'.repeat(40), url: 'https://old.example' },
            }}::jsonb)
    `;
    await harness.sql`
        insert into task_pull_requests (server_id, task_id, repository, number)
        values (${world.serverId}, ${task.id}, 'acme/api', 1423)
    `;
});

afterAll(async () => {
    world?.owner.close();
    await harness?.close();
});

test('the page carries what a person needs to decide, read with rendered HTML', async () => {
    const page = await readPage();
    expect(page).toMatchObject({
        author: { login: 'sage' },
        baseRef: 'main',
        filesTruncated: true,
        headRef: 'fix-login',
        mergeability: { methods: ['squash', 'rebase'], state: 'ready' },
        previewUrl: 'https://preview.example.com/',
        reading: { checks: 'failing', repository: 'acme/api', review: 'changes-requested' },
        tasks: [{ archived: false, chatId: task.chatId, id: task.id, shortId: task.shortId }],
    });
    expect(page.bodyHtml).toContain(signedImage);
    expect(new Set(pull.accepts)).toEqual(new Set(['application/vnd.github.full+json']));
});

test('failing checks come first, then the ones still running', async () => {
    const { checks } = await readPage();
    expect(checks.map((check) => [check.name, check.state])).toEqual([
        ['e2e', 'failing'],
        ['deploy', 'pending'],
        ['build', 'passing'],
        ['docs', 'skipped'],
    ]);
    expect(checks[0]?.summary).toBe('2 tests failed');
});

test('every kind of comment is in one list, oldest first, without empty reviews', async () => {
    const { comments } = await readPage();
    expect(comments.map(({ id, kind, line, resolved }) => ({ id, kind, line, resolved }))).toEqual([
        { id: 'line-32', kind: 'line', line: 4, resolved: false },
        { id: 'review-20', kind: 'changes-requested', line: null, resolved: false },
        { id: 'line-30', kind: 'line', line: 12, resolved: true },
        { id: 'line-31', kind: 'line', line: 12, resolved: true },
        { id: 'comment-40', kind: 'comment', line: null, resolved: false },
    ]);
    expect(comments.at(-1)?.author).toBeNull();
});

test('a file GitHub sends no patch for still names what happened to it', async () => {
    const { files } = await readPage();
    expect(files[0]).toMatchObject({ patch: '@@ -1 +1 @@\n-old\n+new', status: 'changed' });
    expect(files[1]).toMatchObject({
        patch: null,
        path: 'after.png',
        previousPath: 'before.png',
        status: 'renamed',
    });
});

test('conflicts and rules say why it cannot merge', async () => {
    Object.assign(pull, { mergeable: false, mergeableState: 'dirty' });
    expect((await readPage()).mergeability).toEqual({ state: 'conflicts' });
    Object.assign(pull, { mergeable: true, mergeableState: 'blocked' });
    expect((await readPage()).mergeability).toEqual({
        reason: 'A reviewer asked for changes.',
        state: 'blocked',
    });
});

test('a repository or pull request GitHub does not show is unavailable', async () => {
    pull.hidden = 'repository';
    expect(await read()).toEqual({ kind: 'unavailable', reason: 'no-access' });
    pull.hidden = 'pull';
    expect(await read()).toEqual({ kind: 'unavailable', reason: 'not-found' });
    expect(await read('elsewhere/api')).toEqual({ kind: 'unavailable', reason: 'no-access' });
});

test('a person outside the Server reads and merges nothing', async () => {
    const outsider = createHausClient(
        harness,
        await harness.humans.mintSessionToken('user_pull_request_outsider')
    );
    try {
        await expect(outsider.trpc.pullRequest.get.query(key())).rejects.toThrow('not a member');
        await expect(
            outsider.trpc.pullRequest.merge.mutate({
                ...key(),
                headSha: pageHeadSha,
                method: 'squash',
            })
        ).rejects.toThrow('not a member');
        expect(pull.mergedWith).toBeNull();
    } finally {
        outsider.close();
    }
});

test('merging updates the page, the stored reading, and the Task that owns it', async () => {
    const updates = captureTopic(taskUpdatedTopic);
    try {
        expect(await merge()).toEqual({ kind: 'merged' });
        expect(pull.mergedWith).toBe('squash');
        expect(await updates.next((event) => event.taskId === task.id)).toMatchObject({
            pullRequest: { number: 1423, repository: 'acme/api' },
        });
        expect(
            await harness.sql`select state, refresh_requested_at from pull_request_readings`
        ).toEqual([{ refresh_requested_at: null, state: 'merged' }]);
        expect((await readPage()).mergeability).toEqual({ state: 'settled' });
    } finally {
        updates.stop();
    }
});

test('a head that moved since the page was read is never merged, and says it moved', async () => {
    pull.headSha = 'b'.repeat(40);
    expect(await merge()).toEqual({ kind: 'head-moved' });
    expect(pull.mergedWith).toBeNull();
});

test('reading holds a read-only token for the one repository, and merging another', async () => {
    const { mergeability } = await readPage();
    expect(mergeability).toEqual({ methods: ['squash', 'rebase'], state: 'ready' });
    expect(pull.scopes.length).toBeGreaterThan(0);
    for (const { permissions, repositories } of pull.scopes) {
        expect(repositories).toEqual(['api']);
        expect(new Set(Object.values(permissions))).toEqual(new Set(['read']));
    }
    pull.scopes = [];
    expect(await merge()).toEqual({ kind: 'merged' });
    expect(pull.scopes.find(({ method }) => method === 'PUT')).toMatchObject({
        permissions: { contents: 'write' },
        repositories: ['api'],
    });
});

test('a public repository outside the installation stays unavailable', async () => {
    expect(await read('acme/public')).toEqual({ kind: 'unavailable', reason: 'no-access' });
});

test('a part GitHub refuses is missing on its own, and unread checks are not called passing', async () => {
    pull.failing = ['/check-runs', '/files'];
    const page = await readPage();
    expect(page).toMatchObject({
        files: [],
        filesTruncated: false,
        mergeability: { state: 'ready' },
        missing: ['checks', 'files'],
        reading: { checks: 'unknown' },
    });
    expect(page.checks.map((check) => check.name)).toEqual(['deploy']);
    expect(page.comments).toHaveLength(5);
    pull.failing = ['/graphql'];
    expect(await readPage()).toMatchObject({
        mergeability: { methods: ['merge', 'squash', 'rebase'], state: 'ready' },
        missing: [],
    });
});

test('a long conversation keeps its newest comments and says there are more', async () => {
    expect((await readPage()).commentsTruncated).toBe(false);
    pull.moreCommentPages = 1;
    pull.accepts = [];
    const whole = await readPage();
    expect(whole.commentsTruncated).toBe(false);
    expect(plainComments(whole)).toEqual(['comment-40', 'comment-41']);
    const requests = pull.accepts.length;
    pull.moreCommentPages = 8;
    pull.accepts = [];
    const long = await readPage();
    expect(long.commentsTruncated).toBe(true);
    expect(plainComments(long)).toEqual(['comment-47', 'comment-48']);
    expect(pull.accepts.length).toBe(requests + 1);
});

test('a rule GitHub enforces at merge time comes back in its own words', async () => {
    pull.refusal = { message: 'Required status check "e2e" is failing.', status: 405 };
    expect(await merge()).toEqual({
        kind: 'refused',
        reason: 'GitHub said: Required status check "e2e" is failing.',
    });
});

function key(repository = 'acme/api') {
    return { number: 1423, repository, serverId: world.serverId };
}

function read(repository?: string) {
    return world.owner.trpc.pullRequest.get.query(key(repository));
}

function plainComments({ comments }: Awaited<ReturnType<typeof readPage>>) {
    return comments.map(({ id }) => id).filter((id) => id.startsWith('comment-'));
}

async function readPage() {
    const result = await read();
    if (result.kind !== 'page') {
        throw new Error(`The pull request is ${result.reason}.`);
    }
    return result.page;
}

function merge() {
    return world.owner.trpc.pullRequest.merge.mutate({
        ...key(),
        headSha: pageHeadSha,
        method: 'squash',
    });
}
