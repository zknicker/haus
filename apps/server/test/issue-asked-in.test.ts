import { beforeAll, expect, test } from 'bun:test';
import { agentIssueEventSchema, agentIssueSingleResponseSchema } from '@haus/api';
import { agentCreationFixture } from './agent-creation.fixture.ts';
import { createTestChannel } from './channel.fixture.ts';

const fixture = agentCreationFixture();
let orbit: { token: string };
let peer: { token: string };
let productKey: string;
let captainsChannelId: string;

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

async function askInCaptains(content: string) {
    const { message } = await fixture.owner.trpc.chat.send.mutate({
        chatId: captainsChannelId,
        content,
        nonce: `ask-${content}`,
        serverId: fixture.serverId,
    });
    return message.id;
}

async function eventsHeard(agentId: string, code: string) {
    const rows = (await fixture.harness.sql`
        select content from agent_inbox
        where agent_id = ${agentId} and source = 'issue_event'
        order by created_at, id
    `) as { content: string }[];
    return rows
        .map((row) => agentIssueEventSchema.parse(JSON.parse(row.content)))
        .filter((event) => event.code === code);
}

beforeAll(async () => {
    captainsChannelId = (
        await createTestChannel(fixture.owner, {
            agentIds: [fixture.peerAgentId],
            name: 'captains',
            serverId: fixture.serverId,
        })
    ).id;
    orbit = await fixture.mintRunner('run_asked_in_orbit');
    peer = await fixture.mintRunner('run_asked_in_peer', fixture.peerAgentId);
    const own = await write(orbit, '/api/agent/issues/create', { title: 'Home board' });
    productKey = own.code.split('-')[0] ?? '';
});

test('every answer on an Issue brings its filer the message that asked, and no one else', async () => {
    const messageId = await askInCaptains('Do refunds retry?');
    const { code } = await write(peer, '/api/agent/issues/create', {
        assignee: '@orbit',
        from: messageId,
        project: productKey,
        target: '#captains',
        title: 'Do refunds retry?',
    });
    const askedIn = { messageId, target: '#captains' };
    await call(orbit, '/api/agent/issues/comment', { body: 'Yes, three times.', code });
    await write(orbit, '/api/agent/issues/update', { code, state: 'done' });
    expect(await eventsHeard(fixture.peerAgentId, code)).toMatchObject([
        { askedIn, by: '@orbit', change: { body: 'Yes, three times.', kind: 'commented' } },
        { askedIn, change: { kind: 'state_changed', to: 'done' } },
    ]);

    await call(peer, '/api/agent/issues/comment', { body: 'Thanks.', code });
    const [heard] = await eventsHeard(fixture.orbitAgentId, code);
    expect(heard).toMatchObject({ change: { body: 'Thanks.', kind: 'commented' } });
    expect(heard).not.toHaveProperty('askedIn');
});

test('a message that is not in the chat it names files nothing', async () => {
    const issue = {
        assignee: '@orbit',
        from: await askInCaptains('Do refunds expire?'),
        project: productKey,
        title: 'Do refunds expire?',
    };
    const elsewhere = await call(peer, '/api/agent/issues/create', {
        ...issue,
        target: '#product',
    });
    expect(elsewhere.status).not.toBe(200);
    expect(elsewhere.body).toMatchObject({ message: 'That message is not in #product.' });
    expect((await call(peer, '/api/agent/issues/create', issue)).status).toBe(400);
    expect(await fixture.harness.sql`select id from issues where title = ${issue.title}`).toEqual(
        []
    );
});
