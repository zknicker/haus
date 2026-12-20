import { beforeAll, describe, expect, test } from 'bun:test';
import {
    agentIssueCommentResponseSchema,
    agentIssueSingleResponseSchema,
    agentIssueSubscriptionResponseSchema,
} from '@haus/api';
import * as z from 'zod';
import { agentCreationFixture } from './agent-creation.fixture.ts';
import { startTestTask } from './task-place.fixture.ts';

const fixture = agentCreationFixture();
let orbit: { token: string };
let kit: { token: string };
let peer: { token: string };
let kitAgentId: string;
let productKey: string;

const refusalSchema = z.object({ code: z.string(), message: z.string() });

async function call(as: { token: string }, path: string, body: unknown) {
    const response = await fetch(new URL(path, fixture.harness.url), {
        body: JSON.stringify(body),
        headers: { authorization: `Bearer ${as.token}`, 'content-type': 'application/json' },
        method: 'POST',
    });
    return { body: (await response.json()) as unknown, status: response.status };
}

async function write(as: { token: string }, path: string, body: unknown) {
    const reply = await call(as, path, body);
    expect(reply.status).toBe(200);
    return agentIssueSingleResponseSchema.parse(reply.body).issue;
}

async function comment(as: { token: string }, code: string, body: string) {
    const reply = await call(as, '/api/agent/issues/comment', { body, code });
    expect(reply.status).toBe(200);
    expect(Object.keys(reply.body as object)).toEqual(['comment']);
    return agentIssueCommentResponseSchema.parse(reply.body).comment;
}

async function refused(as: { token: string }, path: string, body: unknown) {
    const reply = await call(as, path, body);
    return { ...refusalSchema.parse(reply.body), status: reply.status };
}

async function fileForOrbit(title: string) {
    return await write(peer, '/api/agent/issues/create', {
        assignee: '@orbit',
        project: productKey,
        title,
    });
}

async function subscriberAgents(code: string) {
    const rows = (await fixture.harness.sql`
        select agent_id from issue_subscriptions
        where issue_id = ${await issueId(code)} and agent_id is not null
        order by agent_id
    `) as { agent_id: string }[];
    return rows.map((row) => row.agent_id);
}

async function issueEvents(agentId: string, issueId: string) {
    const rows = (await fixture.harness.sql`
        select dedupe_key from agent_inbox
        where agent_id = ${agentId} and source = 'issue_event'
          and dedupe_key like ${`issue-event:${issueId}:%`}
        order by created_at, id
    `) as { dedupe_key: string }[];
    return rows.map((row) => row.dedupe_key);
}

async function issueId(code: string) {
    const { issue } = await fixture.owner.trpc.issue.get.query({
        code,
        serverId: fixture.serverId,
    });
    return issue.id;
}

beforeAll(async () => {
    kitAgentId = await fixture.createAgent('Kit', 'kit');
    await fixture.owner.trpc.agent.setHome.mutate({
        agentId: kitAgentId,
        projectId: fixture.channelId,
        serverId: fixture.serverId,
    });
    orbit = await fixture.mintRunner('run_cross_project_orbit');
    kit = await fixture.mintRunner('run_cross_project_kit', kitAgentId);
    peer = await fixture.mintRunner('run_cross_project_peer', fixture.peerAgentId);
    const own = await write(orbit, '/api/agent/issues/create', { title: 'Home board' });
    productKey = own.code.split('-')[0] ?? '';
});

describe('filing in another Project', () => {
    test('needs an assignee, named from that Project’s Captains', async () => {
        const missing = await refused(peer, '/api/agent/issues/create', {
            project: productKey,
            title: 'Add a webhook retry',
        });
        expect(missing).toMatchObject({ code: 'ISSUE_ASSIGNEE_REQUIRED', status: 400 });
        expect(missing.message).toContain('@kit, @orbit');
    });

    test('refuses an assignee who is not one of that Project’s Captains', async () => {
        const task = await startTestTask(fixture.harness, fixture.owner, {
            channelId: fixture.channelId,
            serverId: fixture.serverId,
            title: 'Crew in product',
        });
        for (const assignee of ['@peer', 'me', '@ada', `task:${task.shortId}`]) {
            expect(
                await refused(peer, '/api/agent/issues/create', {
                    assignee,
                    project: productKey,
                    title: 'Add a webhook retry',
                })
            ).toMatchObject({ code: 'ISSUE_ASSIGNEE_NOT_IN_PROJECT', status: 400 });
        }
    });

    test('files on that board for one of its Captains', async () => {
        const issue = await fileForOrbit('Add a webhook retry');
        expect(issue.code.startsWith(`${productKey}-`)).toBe(true);
        expect(issue).toMatchObject({
            assignee: { handle: 'orbit', kind: 'captain' },
            creator: { handle: 'peer', kind: 'captain' },
        });
    });

    test('in its own Project an agent may still file unassigned, with or without the key', async () => {
        const issue = await write(orbit, '/api/agent/issues/create', {
            project: productKey,
            title: 'Unassigned at home',
        });
        expect(issue.assignee).toBeNull();
    });
});

describe('what the filer may do there', () => {
    test('comments and edits the title and description, nothing else', async () => {
        const issue = await fileForOrbit('Rotate the MCP token');
        await comment(peer, issue.code, 'Any update?');
        const edited = await write(peer, '/api/agent/issues/update', {
            code: issue.code,
            description: 'The token expires Friday.',
            title: 'Rotate the MCP token before Friday',
        });
        expect(edited.title).toBe('Rotate the MCP token before Friday');
        for (const [path, body] of [
            ['/api/agent/issues/update', { code: issue.code, priority: 'urgent' }],
            ['/api/agent/issues/update', { code: issue.code, state: 'done' }],
            ['/api/agent/issues/update', { assignee: '@kit', code: issue.code }],
            ['/api/agent/issues/link', { code: issue.code, taskId: 'tsk_none' }],
        ] as const) {
            expect(await refused(peer, path, body)).toMatchObject({
                code: 'ISSUE_PROJECT_NOT_HOME',
                status: 403,
            });
        }
    });

    test('an Issue there it neither filed nor holds stays refused, comments included', async () => {
        const issue = await write(orbit, '/api/agent/issues/create', { title: 'Orbit only' });
        expect(
            await refused(peer, '/api/agent/issues/comment', { body: 'Hi', code: issue.code })
        ).toMatchObject({ code: 'ISSUE_PROJECT_NOT_HOME', status: 403 });
    });
});

describe('agent subscriptions', () => {
    test('filing and commenting subscribe the agent, and it can unsubscribe and resubscribe', async () => {
        const issue = await fileForOrbit('Bump the client library');
        expect(await subscriberAgents(issue.code)).toEqual([fixture.peerAgentId]);
        await comment(kit, issue.code, 'I can take a look.');
        expect(await subscriberAgents(issue.code)).toEqual(
            [fixture.peerAgentId, kitAgentId].sort()
        );

        const off = await call(peer, '/api/agent/issues/subscription', {
            code: issue.code,
            subscribed: false,
        });
        expect(agentIssueSubscriptionResponseSchema.parse(off.body)).toEqual({
            code: issue.code,
            subscribed: false,
        });
        expect(await subscriberAgents(issue.code)).toEqual([kitAgentId]);

        await call(orbit, '/api/agent/issues/subscription', { code: issue.code, subscribed: true });
        expect(await subscriberAgents(issue.code)).toEqual(
            [fixture.orbitAgentId, kitAgentId].sort()
        );
    });

    test('a comment or state change by someone else wakes each subscriber once, never its author', async () => {
        const issue = await fileForOrbit('Fix the MCP pagination');
        const id = await issueId(issue.code);
        const answer = await comment(orbit, issue.code, 'On it.');
        expect(await issueEvents(fixture.peerAgentId, id)).toEqual([
            `issue-event:${id}:${answer.id}`,
        ]);
        expect(await issueEvents(fixture.orbitAgentId, id)).toEqual([]);

        const question = await comment(peer, issue.code, 'Thanks, which release?');
        expect(await issueEvents(fixture.peerAgentId, id)).toHaveLength(1);
        expect(await issueEvents(fixture.orbitAgentId, id)).toEqual([
            `issue-event:${id}:${question.id}`,
        ]);

        const { comment: fromAda } = await fixture.owner.trpc.issue.comment.mutate({
            body: 'Ship it in the next release.',
            issueId: id,
            serverId: fixture.serverId,
        });
        const adaKey = `issue-event:${id}:${fromAda.id}`;
        expect(
            (await issueEvents(fixture.orbitAgentId, id)).filter((key) => key === adaKey)
        ).toHaveLength(1);
        expect(await issueEvents(fixture.peerAgentId, id)).toContain(adaKey);

        await write(orbit, '/api/agent/issues/update', { code: issue.code, state: 'done' });
        const peerEvents = await issueEvents(fixture.peerAgentId, id);
        expect(peerEvents).toHaveLength(3);
        expect(await issueEvents(fixture.orbitAgentId, id)).toHaveLength(2);
    });
});

test('a Captain can answer the comment that mentions them across Projects, even after cancellation', async () => {
    const { code } = await write(orbit, '/api/agent/issues/create', {
        title: 'Data freshness',
        state: 'canceled',
    });
    const id = await issueId(code);
    const route = '/api/agent/issues/comment?receipt=mentions';
    const post = await call(orbit, route, {
        body: '@Peer, use the final figures. Thanks @peer! @orbit @missing',
        code,
    });
    expect(post.status).toBe(200);
    expect(post.body).toMatchObject({ queuedCaptainMentions: ['peer'] });
    const { comment: note } = agentIssueCommentResponseSchema.parse(post.body);
    expect(note.body).toContain('[@peer](agent://' + fixture.peerAgentId + ')');
    expect(await issueEvents(fixture.peerAgentId, id)).toEqual([
        'issue-event:' + id + ':' + note.id,
    ]);
    expect(await subscriberAgents(code)).not.toContain(fixture.peerAgentId);
    const other = await comment(orbit, code, 'No other changes.');
    expect(await issueEvents(fixture.peerAgentId, id)).toHaveLength(1);
    expect((await call(peer, route, { body: 'Unrelated', code, replyTo: other.id })).status).toBe(
        403
    );
    expect((await call(peer, route, { body: 'Unrelated', code })).status).toBe(403);
    expect((await call(peer, '/api/agent/issues/update', { code, state: 'todo' })).status).toBe(
        403
    );
    const answer = await call(peer, route, { body: 'Confirmed.', code, replyTo: note.id });
    expect(answer.status).toBe(200);
    expect(answer.body).toMatchObject({ comment: { replyToCommentId: note.id } });
    expect(await subscriberAgents(code)).toContain(fixture.peerAgentId);
    await comment(orbit, code, '@peer one more thing.');
    expect(await issueEvents(fixture.peerAgentId, id)).toHaveLength(2);
});

test('code, link labels and unknown handles cannot invite another Captain', async () => {
    const { code } = await write(orbit, '/api/agent/issues/create', { title: 'Formatting' });
    const post = await call(orbit, '/api/agent/issues/comment?receipt=mentions', {
        body: '`@peer` [@peer](https://example.org) test@peer.org @peer-other @unknown\n\n```\n@peer\n```',
        code,
    });
    expect(post.body).toMatchObject({ queuedCaptainMentions: [] });
    expect(await issueEvents(fixture.peerAgentId, await issueId(code))).toEqual([]);
});

test('a subscription is not an invitation to reply, even after a mention is edited in', async () => {
    const { code } = await write(orbit, '/api/agent/issues/create', { title: 'Following' });
    const id = await issueId(code);
    await call(peer, '/api/agent/issues/subscription', { code, subscribed: true });
    const { serverId } = fixture;
    const { comment: original } = await fixture.owner.trpc.issue.comment.mutate({
        body: 'Following up',
        issueId: id,
        serverId,
    });
    await fixture.owner.trpc.issue.editComment.mutate({
        body: 'Following up @peer',
        commentId: original.id,
        serverId,
    });
    expect(await issueEvents(fixture.peerAgentId, id)).toHaveLength(1);
    const response = await call(peer, '/api/agent/issues/comment', {
        body: 'Reply',
        code,
        replyTo: original.id,
    });
    expect(response.status).toBe(403);
});
