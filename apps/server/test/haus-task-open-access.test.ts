import { beforeAll, expect, test } from 'bun:test';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { agentCreationFixture } from './agent-creation.fixture.ts';
import { createTestChannel } from './channel.fixture.ts';
import { createTestProject } from './project.fixture.ts';

const fixture = agentCreationFixture();
let opsId: string;
let opsChannelId: string;
let opsAgentId: string;

beforeAll(async () => {
    const { owner, serverId } = fixture;
    opsAgentId = await fixture.createAgent('Opsy', 'opsy');
    opsId = (
        await createTestProject(owner, {
            homeAgentIds: [opsAgentId],
            key: 'OPS',
            name: 'ops',
            serverId,
        })
    ).id;
    opsChannelId = (
        await createTestChannel(owner, { agentIds: [opsAgentId], name: 'ops', serverId })
    ).id;
});

async function agentCall(runner: { token: string }, path: string, body?: unknown) {
    const response = await fetch(new URL(path, fixture.harness.url), {
        body: body === undefined ? undefined : JSON.stringify(body),
        headers: { authorization: `Bearer ${runner.token}`, 'content-type': 'application/json' },
        method: body === undefined ? 'GET' : 'POST',
    });
    return { body: (await response.json()) as Record<string, unknown>, status: response.status };
}

function humanSend(chatId: string, content: string) {
    return fixture.owner.trpc.chat.send.mutate({
        chatId,
        content,
        nonce: createOpaqueId('non'),
        serverId: fixture.serverId,
    });
}

async function inboxAgentsFor(messageId: string) {
    const rows = (await fixture.harness.sql`
        select agent_id from agent_inbox where dedupe_key = ${messageId} order by agent_id
    `) as { agent_id: string }[];
    return rows.map((row) => row.agent_id);
}

async function historyContents(runner: { token: string }, target: string) {
    const read = await agentCall(runner, `/api/agent/history?target=${target}&limit=20`);
    return {
        contents: (read.body.messages as { content: string }[]).map((message) => message.content),
        status: read.status,
    };
}

test('ops is home to its own Agent only', async () => {
    expect(
        await fixture.harness.sql`
            select id from agents where home_project_id = ${opsId}
        `
    ).toEqual([{ id: opsAgentId }]);
});

test('an Agent outside ops reads a filed Task there, but cannot set a reminder on it or archive it', async () => {
    const { owner, serverId } = fixture;
    const { task } = await owner.trpc.task.create.mutate({
        projectId: opsId,
        serverId,
        title: 'Rotate the ops credentials',
    });
    const target = `task:${task.shortId}`;
    const peer = await fixture.mintRunner('run_open_access_peer', fixture.peerAgentId);

    const refused = await agentCall(peer, '/api/agent/messages/send', {
        content: 'Picking this up now.',
        nonce: 'open-access-peer-send',
        target,
    });
    expect(refused).toMatchObject({ body: { code: 'INVALID_TARGET' }, status: 404 });
    const reply = await humanSend(task.chatId ?? '', 'The old key expires Friday.');
    expect(await inboxAgentsFor(reply.message.id)).toEqual([]);

    expect(await historyContents(peer, target)).toEqual({
        contents: ['The old key expires Friday.'],
        status: 200,
    });
    expect(await agentCall(peer, `/api/agent/messages/${reply.message.id}`)).toMatchObject({
        body: { message: { content: 'The old key expires Friday.' } },
        status: 200,
    });
    expect(await agentCall(peer, `/api/agent/tasks/show?task=${task.shortId}`)).toMatchObject({
        body: { task: { archivedAt: null, shortId: task.shortId } },
        status: 200,
    });
    expect(
        await agentCall(peer, '/api/agent/reminders/schedule', {
            commandId: 'open-access-peer-reminder',
            fireAt: new Date(Date.now() + 3_600_000).toISOString(),
            target,
            title: 'Confirm the new key works',
        })
    ).toMatchObject({ body: { code: 'POST_OUTSIDE_PROJECT' }, status: 403 });
    expect(await agentCall(peer, '/api/agent/tasks/archive', { task: task.shortId })).toMatchObject(
        { body: { code: 'POST_OUTSIDE_PROJECT' }, status: 403 }
    );
    expect(await agentCall(peer, `/api/agent/tasks/show?task=${task.shortId}`)).toMatchObject({
        body: { task: { archivedAt: null } },
    });
});

test('an Agent outside #ops reads #ops and its Tasks but posts in neither', async () => {
    const opsy = await fixture.mintRunner('run_open_access_opsy', opsAgentId, opsChannelId);
    const orbit = await fixture.mintRunner('run_open_access_orbit');
    const elsewhere = await humanSend(fixture.channelId, 'The ops dashboard is down');
    const body = {
        brief: 'Restore the ops dashboard.',
        from: elsewhere.message.id,
        machine: fixture.computerId,
        target: '#product',
        title: 'Restore the ops dashboard',
    };
    expect(await agentCall(opsy, '/api/agent/tasks/start', body)).toMatchObject({
        body: { code: 'POST_OUTSIDE_CHANNEL' },
        status: 403,
    });

    const origin = await humanSend(opsChannelId, 'The ops dashboard is down again');
    const home = { ...body, from: origin.message.id, target: '#ops' };
    const first = await agentCall(opsy, '/api/agent/tasks/start', home);
    const started =
        first.body.state === 'held' ? await agentCall(opsy, '/api/agent/tasks/start', home) : first;
    expect(started.status).toBe(200);
    const target = started.body.target as string;
    const { shortId } = started.body.task as { shortId: string };
    expect(
        await agentCall(orbit, '/api/agent/tasks/send', {
            body: 'Looking at the dashboard host.',
            task: shortId,
        })
    ).toMatchObject({ body: { code: 'TASK_SEND_NOT_CAPTAIN' }, status: 403 });
    const task = await fixture.owner.trpc.task.get.query({ serverId: fixture.serverId, shortId });
    const reply = await humanSend(task.chatId ?? '', 'It went down at noon.');
    expect(await inboxAgentsFor(reply.message.id)).toEqual([task.agentId ?? '']);
    expect(await historyContents(orbit, target)).toEqual({
        contents: ['Restore the ops dashboard.', 'It went down at noon.'],
        status: 200,
    });

    expect(
        await agentCall(orbit, '/api/agent/messages/send', {
            content: 'Posting top-level here.',
            nonce: 'open-access-orbit-channel',
            target: '#ops',
        })
    ).toMatchObject({ body: { code: 'POST_OUTSIDE_CHANNEL' }, status: 403 });
    expect(await historyContents(orbit, '%23ops')).toEqual({
        contents: ['The ops dashboard is down again'],
        status: 200,
    });
});
