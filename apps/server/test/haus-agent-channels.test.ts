import { beforeAll, expect, test } from 'bun:test';
import { agentCreationFixture } from './agent-creation.fixture.ts';
import { createTestChannel } from './channel.fixture.ts';

const fixture = agentCreationFixture();
let runner: { runId: string; token: string };

beforeAll(async () => {
    runner = await fixture.mintRunner('run_agent_channels', fixture.orbitAgentId);
});

test('a Captain starts a channel, and its first message is there from the start', async () => {
    const created = await start({ members: ['peer', '@Ada'], name: 'retries' });

    expect(created).toMatchObject({
        body: {
            channel: {
                archived: false,
                member: true,
                members: ['orbit', 'peer', 'ada'],
                name: 'retries',
            },
            message: { content: 'Why twice?', sender: { handle: 'orbit' }, sequence: 1 },
            state: 'sent',
        },
        status: 200,
    });
});

test('a taken name posts nothing, whatever its case, and says who is there', async () => {
    const channel = await createTestChannel(fixture.owner, {
        agentIds: [fixture.peerAgentId],
        name: 'taken',
        serverId: fixture.serverId,
    });
    await fixture.owner.trpc.chat.archiveChannel.mutate({
        chatId: channel.id,
        serverId: fixture.serverId,
    });

    const answered = await start({ members: ['cove'], name: 'Taken' });

    expect(answered).toEqual({
        body: {
            channel: {
                archived: true,
                id: channel.id,
                member: false,
                members: ['peer', 'ada'],
                name: 'taken',
            },
            state: 'exists',
        },
        status: 200,
    });
    expect(await messageCount(channel.id)).toBe(0);
});

test('starting it again after a lost response returns the first answer and posts nothing', async () => {
    const input = { members: ['peer'], name: 'lost-response', nonce: 'lost-response-start' };
    const first = await start(input);

    expect(await start(input)).toEqual(first);

    const { channel } = first.body as { channel: { id: string } };
    expect(await messageCount(channel.id)).toBe(1);
    expect(await start({ ...input, content: 'Something else.' })).toMatchObject({
        body: { code: 'SEND_FAILED' },
        status: 409,
    });
    const cove = await fixture.mintRunner('run_agent_channels_cove', fixture.coveAgentId);
    expect(
        await fixture.post('/api/agent/channels', cove, { ...input, content: 'Why twice?' })
    ).toMatchObject({ body: { state: 'exists' }, status: 200 });
    expect(await messageCount(channel.id)).toBe(1);
});

test('a refused start leaves no channel behind', async () => {
    const unknown = await start({ members: ['nobody'], name: 'left-behind' });
    const lost = await start({ from: 'zzzzzzzz', members: [], name: 'left-behind' });
    const empty = await start({ content: '  ', members: [], name: 'left-behind' });

    expect(unknown).toMatchObject({
        body: { code: 'INVALID_TARGET', message: 'Nobody on this Server has the handle @nobody.' },
        status: 404,
    });
    expect(lost).toMatchObject({ body: { code: 'INVALID_TARGET' }, status: 404 });
    expect(empty).toMatchObject({ body: { code: 'INVALID_ARG' }, status: 400 });
    expect(await listedNames()).not.toContain('left-behind');
});

test('the first message records the message it was asked in', async () => {
    const asked = await fixture.owner.trpc.chat.send.mutate({
        chatId: await captainChatId(fixture.orbitAgentId),
        content: 'Can you find out why retries fire twice?',
        nonce: 'agent_channels_asked',
        serverId: fixture.serverId,
    });

    const created = await start({
        from: asked.message.id.slice(4, 12),
        members: ['peer'],
        name: 'asked-for',
    });

    expect(created.status).toBe(200);
    const { message } = created.body as { message: { id: string } };
    const causes = await fixture.harness.sql`
        select asked_message_id, attribution, kind from message_causes
        where message_id = ${message.id}
    `;
    expect([...causes]).toEqual([
        { asked_message_id: asked.message.id, attribution: 'explicit', kind: 'message' },
    ]);
});

test('a Captain adds others, joins by naming itself, and leaves', async () => {
    const channel = await createTestChannel(fixture.owner, {
        name: 'membership',
        serverId: fixture.serverId,
    });
    const target = '#membership';

    const refused = await write('archive', { target });
    const added = await write('add', { members: ['orbit', 'peer'], target });
    const left = await write('leave', { target });

    expect(refused).toMatchObject({ body: { code: 'CHANNEL_DENIED' }, status: 403 });
    expect(added.body).toMatchObject({
        channel: { member: true, members: ['orbit', 'peer', 'ada'] },
    });
    expect(left.body).toMatchObject({ channel: { member: false, members: ['peer', 'ada'] } });
    expect(await messageCount(channel.id)).toBe(0);
});

test('leaving with an open claim is refused with the reason', async () => {
    await start({ members: [], name: 'busy-here' });
    await fixture.post('/api/agent/claims/create', runner, {
        assignee: '@orbit',
        nonce: 'agent_channels_claim',
        target: '#busy-here',
        titles: ['Find the double retry'],
    });

    expect(await write('leave', { target: '#busy-here' })).toMatchObject({
        body: {
            code: 'CHANNEL_MEMBER_HAS_WORK',
            message:
                '@orbit still has open work in #busy-here: Claim #1. Finish or cancel it first.',
        },
        status: 409,
    });
});

test('an archived channel stays in the list, marked, and the next message brings it back', async () => {
    await start({ members: ['peer'], name: 'finished' });

    const archived = await write('archive', { target: '#finished' });
    const listed = (await list()).find(({ name }) => name === 'finished');
    const directory = await read('/api/agent/server?channels=true');
    await fixture.post('/api/agent/messages/send', runner, {
        content: 'One more thing.',
        nonce: 'agent_channels_back',
        target: '#finished',
    });

    expect(archived.body).toMatchObject({ channel: { archived: true } });
    expect(listed).toMatchObject({ archived: true, member: true, members: ['orbit', 'peer'] });
    expect(names(directory.channels)).not.toContain('finished');
    expect((await list()).find(({ name }) => name === 'finished')).toMatchObject({
        archived: false,
    });
});

test('members lists what each Captain owns and each person’s timezone', async () => {
    await start({ members: ['cove', 'ada'], name: 'who-is-here' });

    expect(await read('/api/agent/channels/members?target=%23who-is-here')).toEqual({
        members: [
            { description: 'Field guide', handle: 'cove', role: 'agent' },
            { description: null, handle: 'orbit', role: 'agent' },
            { description: null, handle: 'ada', role: 'human', timezone: null },
        ],
        target: '#who-is-here',
    });
});

test('server info lists channels and Projects apart, with home Captains', async () => {
    const directory = await read('/api/agent/server?query=product');

    expect(directory.channels).toEqual([
        expect.objectContaining({ member: true, members: ['orbit', 'ada'], name: 'product' }),
    ]);
    expect(directory.projects).toEqual([
        {
            archived: false,
            captains: ['orbit'],
            description: null,
            home: true,
            key: expect.any(String),
            name: 'product',
        },
    ]);
    expect(directory.total).toEqual({ agents: 0, channels: 1, humans: 0, projects: 1 });
});

async function start(input: {
    content?: string;
    from?: string;
    members: string[];
    name: string;
    nonce?: string;
}) {
    return await fixture.post('/api/agent/channels', runner, {
        content: 'Why twice?',
        nonce: crypto.randomUUID(),
        ...input,
    });
}

async function write(action: 'add' | 'archive' | 'leave', body: object) {
    return await fixture.post(`/api/agent/channels/${action}`, runner, body);
}

async function read(path: string) {
    const response = await fetch(new URL(path, fixture.harness.url), {
        headers: { authorization: `Bearer ${runner.token}` },
    });
    expect(response.status).toBe(200);
    return (await response.json()) as Record<string, Record<string, unknown>[]>;
}

async function list() {
    return (await read('/api/agent/channels')).channels ?? [];
}

async function listedNames() {
    return names(await list());
}

function names(channels: Record<string, unknown>[] = []) {
    return channels.map(({ name }) => name);
}

async function messageCount(chatId: string) {
    const [row] = (await fixture.harness.sql`
        select count(*)::int as count from chat_messages where chat_id = ${chatId}
    `) as { count: number }[];
    return row?.count;
}

async function captainChatId(agentId: string) {
    const [row] = (await fixture.harness.sql`
        select id from chats where kind = 'captain' and captain_agent_id = ${agentId}
    `) as { id: string }[];
    return row?.id ?? '';
}
