import { expect, test } from 'bun:test';
import { parseAgentReferenceTarget } from '@haus/api';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { agentHearingFixture } from './agent-hearing.fixture.ts';
import { createInlineReplyHelpers } from './haus-inline-replies-helpers.ts';

const hearing = agentHearingFixture();
const { agents, channel, fixture, heard, send, startTask } = hearing;
const { sendAgentMessage } = createInlineReplyHelpers(fixture);

test('a person @mentioning a Captain outside the channel or the Task’s Project is refused, and nothing is sent', async () => {
    const task = await startTask('web', 'Wire the checkout');

    for (const [chatId, code, message] of [
        [channel('web'), 'MENTION_OUTSIDE_CHANNEL', '@bex isn’t in #web'],
        [task.chatId, 'MENTION_OUTSIDE_PROJECT', '@bex works in api'],
    ] as const) {
        const nonce = createOpaqueId('n');
        await expect(
            fixture.owner.trpc.chat.send.mutate({
                chatId,
                content: 'Can @bex check the API?',
                nonce,
                serverId: fixture.serverId,
            })
        ).rejects.toMatchObject({
            data: { chatLane: { code }, code: 'FORBIDDEN' },
            message: expect.stringContaining(message),
        });
        expect(
            await fixture.harness.sql`select id from chat_messages where nonce = ${nonce}`
        ).toEqual([]);
    }
});

test('a person outside the channel cannot be @mentioned there, by a person or a Captain', async () => {
    const dana = await joinServer('dana');
    const content = `[@dana](user://${dana}) can you look?`;

    await expect(
        fixture.owner.trpc.chat.send.mutate({
            chatId: channel('web'),
            content,
            nonce: createOpaqueId('n'),
            serverId: fixture.serverId,
        })
    ).rejects.toMatchObject({
        data: { chatLane: { code: 'MENTION_OUTSIDE_CHANNEL' } },
        message: expect.stringContaining('@dana isn’t in #web'),
    });
    const ari = await fixture.mintRunner(createOpaqueId('run'), agents.ari, channel('web'));
    const refused = await sendAgentMessage(ari.token, {
        content: '@dana can you look?',
        nonce: createOpaqueId('n'),
        target: '#web',
    });
    expect(refused).toMatchObject({ body: { code: 'MENTION_OUTSIDE_CHANNEL' }, status: 403 });

    await fixture.owner.trpc.chat.addChannelMembers.mutate({
        chatId: channel('web'),
        serverId: fixture.serverId,
        userIds: [dana],
    });
    const sent = await fixture.owner.trpc.chat.send.mutate({
        chatId: channel('web'),
        content,
        nonce: createOpaqueId('n'),
        serverId: fixture.serverId,
    });
    expect(sent.idempotent).toBe(false);
});

test('an Agent @mentioning a Captain outside the channel is refused, and told how to add it', async () => {
    const ari = await fixture.mintRunner(createOpaqueId('run'), agents.ari, channel('web'));
    const sent = await sendAgentMessage(ari.token, {
        content: '@bex can you check the API?',
        nonce: createOpaqueId('n'),
        target: '#web',
    });

    expect(sent).toMatchObject({
        body: {
            code: 'MENTION_OUTSIDE_CHANNEL',
            nextAction: expect.stringContaining('haus channel add "#web" @bex'),
        },
        status: 403,
    });
});

test('a person with no handle is named, and no command that cannot add them is offered', async () => {
    const eve = await joinServer('eve');
    await fixture.harness.sql`update server_memberships set handle = null where user_id = ${eve}`;
    await fixture.harness.sql`update users set display_name = 'Eve Adams' where id = ${eve}`;
    const ari = await fixture.mintRunner(createOpaqueId('run'), agents.ari, channel('web'));

    const refused = await sendAgentMessage(ari.token, {
        content: `[@Eve Adams](user://${eve}) and @bex can look`,
        nonce: createOpaqueId('n'),
        target: '#web',
    });

    expect(refused).toMatchObject({
        body: {
            code: 'MENTION_OUTSIDE_CHANNEL',
            message: '@bex, Eve Adams aren’t in #web, so this won’t reach them.',
            nextAction:
                'Remove the @mention and send again. Eve Adams has no handle yet, so they join from the App.',
        },
        status: 403,
    });
});

test('text an Agent writes may name a Captain outside the channel, who does not hear it', async () => {
    const ari = await fixture.mintRunner(createOpaqueId('run'), agents.ari, channel('web'));
    const nonce = createOpaqueId('n');
    const sent = await sendAgentMessage(ari.token, {
        content: '@bex wrote this check.',
        nonce,
        spoken: true,
        target: '#web',
    });

    expect(sent.status).toBe(200);
    const [message] = (await fixture.harness.sql`
        select id from chat_messages where nonce = ${nonce}
    `) as { id: string }[];
    expect(await heard(message?.id ?? '')).not.toContain('bex');
});

test('a mention of a member from another Project reaches it', async () => {
    const message = await send(channel('everyone'), 'Can @bex check the API?');
    const [bex] = (await fixture.harness.sql`
        select mentioned from agent_inbox where dedupe_key = ${message} and agent_id = ${agents.bex}
    `) as { mentioned: boolean }[];

    expect(await heard(message)).toContain('ari');
    expect(bex?.mentioned).toBe(true);
    const ari = await fixture.mintRunner(createOpaqueId('run'), agents.ari, channel('everyone'));
    const sent = await sendAgentMessage(ari.token, {
        content: '@bex the API answers again.',
        nonce: createOpaqueId('n'),
        target: '#everyone',
    });
    expect(sent.status).toBe(200);
});

test('a mention in a Captain chat still renders and wakes only that Captain', async () => {
    const sent = await fixture.owner.trpc.chat.send.mutate({
        agentId: agents.ari ?? '',
        content: 'Ask @bex later.',
        nonce: createOpaqueId('n'),
        serverId: fixture.serverId,
        targetKind: 'captain',
    });

    expect(await heard(sent.message.id)).toEqual(['ari']);
});

test('an Agent cannot post in a channel it is not in, but still reads it', async () => {
    const posted = await send(channel('web'), 'Images are slow on mobile.');
    const bex = await fixture.mintRunner(createOpaqueId('run'), agents.bex, channel('web'));

    expect(
        await fixture.post('/api/agent/messages/send', bex, {
            content: 'I can help.',
            nonce: createOpaqueId('n'),
            target: '#web',
        })
    ).toMatchObject({ body: { code: 'POST_OUTSIDE_CHANNEL' }, status: 403 });

    const read = await fetch(
        new URL('/api/agent/history?target=%23web&limit=50', fixture.harness.url),
        {
            headers: { authorization: `Bearer ${bex.token}` },
        }
    );
    const history = (await read.json()) as { messages: { id: string }[] };
    expect(read.status).toBe(200);
    expect(history.messages.map((message) => message.id)).toContain(posted);
});

test('a channel’s mention options list every Captain; a Task’s list the ones homed there', async () => {
    const task = await startTask('web', 'Pick the fonts');

    expect(await mentionHandles(channel('web'))).toEqual(
        expect.arrayContaining(['ari', 'bex', 'cyl', 'dov', 'gus'])
    );
    expect(await mentionHandles(task.chatId)).toEqual(['ari', 'cyl']);
});

async function joinServer(handle: string) {
    const client = await fixture.signIn(`user_lane_${handle}`, [`${handle}@haus.test`]);
    await client.trpc.server.list.query();
    client.close();
    const userId = await fixture.readUserId(`user_lane_${handle}`);
    await fixture.harness.sql`
        insert into server_memberships (id, server_id, user_id, role, handle)
        values (${createOpaqueId('mem')}, ${fixture.serverId}, ${userId}, 'member', ${handle})
    `;
    return userId;
}

async function mentionHandles(chatId: string) {
    const { options } = await fixture.owner.trpc.chat.mentionOptions.query({
        agentIds: [],
        chatId,
        serverId: fixture.serverId,
    });
    const ids = options.flatMap((option) =>
        option.kind === 'agent' ? [parseAgentReferenceTarget(option.id) ?? ''] : []
    );
    const handleById = new Map(Object.entries(agents).map(([handle, id]) => [id, handle]));
    return ids.map((id) => handleById.get(id) ?? id).toSorted();
}
