import { afterAll, beforeAll, expect, test } from 'bun:test';
import { parseAgentReferenceTarget } from '@haus/api';
import { requireMentionsInLane } from '../src/chats/chat-lane.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { agentHearingFixture } from './agent-hearing.fixture.ts';
import { createInlineReplyHelpers } from './haus-inline-replies-helpers.ts';

const hearing = agentHearingFixture();
const { agents, fixture, heard, project, send, startTask } = hearing;
const { sendAgentMessage } = createInlineReplyHelpers(fixture);
let connection: HausConnection;
let allTarget = '';

beforeAll(async () => {
    connection = await connectHausDatabase(fixture.harness.databaseUrl);
    const [all] = (await fixture.harness.sql`
        select name from chats where id = ${hearing.hausId}
    `) as { name: string }[];
    allTarget = `#${all?.name}`;
});

afterAll(async () => {
    await connection?.close();
});

test('a person @mentioning a Captain from another Project is refused, and nothing is sent', async () => {
    const task = await startTask('web', 'Wire the checkout');

    for (const chatId of [project('web'), task.chatId]) {
        const nonce = createOpaqueId('n');
        await expect(
            fixture.owner.trpc.chat.send.mutate({
                chatId,
                content: 'Can @bex check the API?',
                nonce,
                serverId: fixture.serverId,
            })
        ).rejects.toMatchObject({
            data: { code: 'FORBIDDEN' },
            message: expect.stringContaining('@bex works in #api'),
        });
        expect(
            await fixture.harness.sql`select id from chat_messages where nonce = ${nonce}`
        ).toEqual([]);
    }
    await expect(
        requireMentionsInLane(connection.db, {
            chatId: project('web'),
            content: 'Can @bex check the API?',
            serverId: fixture.serverId,
        })
    ).rejects.toMatchObject({ code: 'MENTION_OUTSIDE_PROJECT' });
});

test('an Agent @mentioning a Captain from another Project is refused with its code', async () => {
    const ari = await fixture.mintRunner(createOpaqueId('run'), agents.ari, project('web'));
    const sent = await sendAgentMessage(ari.token, {
        content: '@bex can you check the API?',
        nonce: createOpaqueId('n'),
        target: '#web',
    });

    expect(sent).toMatchObject({ body: { code: 'MENTION_OUTSIDE_PROJECT' }, status: 403 });
});

test('text an Agent writes may name a Captain from another Project, who does not hear it', async () => {
    const ari = await fixture.mintRunner(createOpaqueId('run'), agents.ari, project('web'));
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

test('#all reaches every Captain and accepts a mention of any of them', async () => {
    const message = await send(hearing.hausId, 'Can @bex check the API?');
    const [bex] = (await fixture.harness.sql`
        select mentioned from agent_inbox where dedupe_key = ${message} and agent_id = ${agents.bex}
    `) as { mentioned: boolean }[];

    expect(await heard(message)).toContain('ari');
    expect(bex?.mentioned).toBe(true);
    const ari = await fixture.mintRunner(createOpaqueId('run'), agents.ari, hearing.hausId);
    const sent = await sendAgentMessage(ari.token, {
        content: '@bex the API answers again.',
        nonce: createOpaqueId('n'),
        target: allTarget,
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

test("an Agent cannot post in another Project's channel, but still reads it", async () => {
    const posted = await send(project('web'), 'Images are slow on mobile.');
    const bex = await fixture.mintRunner(createOpaqueId('run'), agents.bex, project('web'));

    expect(
        await fixture.post('/api/agent/messages/send', bex, {
            content: 'I can help.',
            nonce: createOpaqueId('n'),
            target: '#web',
        })
    ).toMatchObject({ body: { code: 'POST_OUTSIDE_PROJECT' }, status: 403 });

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

test("a Project's mention options list only its own Captains; #all lists every one", async () => {
    const task = await startTask('web', 'Pick the fonts');

    expect(await mentionHandles(project('web'))).toEqual(['ari', 'cyl']);
    expect(await mentionHandles(task.chatId)).toEqual(['ari', 'cyl']);
    expect(await mentionHandles(hearing.hausId)).toEqual(
        expect.arrayContaining(['ari', 'bex', 'cyl', 'dov', 'gus'])
    );
});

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
