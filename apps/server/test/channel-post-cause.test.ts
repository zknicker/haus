import { expect, test } from 'bun:test';
import { messageCreatedTopic } from '../src/realtime/topics.ts';
import { channelAskFixture } from './channel-ask.fixture.ts';
import { captureTopic } from './realtime-capture.ts';

const ask = channelAskFixture();
const {
    channelOf,
    fixture,
    openRun,
    personAsks,
    personPosts,
    post,
    pull,
    readCause,
    startIdleRun,
} = ask;

test('a channel post from a run one message woke records that message', async () => {
    const channel = await channelOf('cause-one', ['forge', 'sentry']);
    const run = await startIdleRun('forge');
    const asked = await personAsks('forge', 'Why do webhook retries fire twice?');
    expect((await pull(run)).map(({ id }) => id)).toEqual([asked.id]);

    const created = captureTopic(messageCreatedTopic);
    const question = await post(run, {
        content: 'Do retries share a key?',
        target: channel.target,
    });

    expect(question).toMatchObject({ state: 'sent', status: 200 });
    expect(await readCause(question.id)).toEqual({
        asked_message_id: asked.id,
        attribution: 'inferred',
        kind: 'message',
    });
    expect(await created.next((event) => event.messageId === question.id)).toMatchObject({
        asked: { chatId: asked.chatId, messageId: asked.id },
    });
    created.stop();
    expect(await channelPostsOf(asked)).toEqual([
        { channelName: 'cause-one', chatId: channel.chatId, messageId: question.id },
    ]);
});

test('messages sent in a row by one person count as one ask, linked to the newest', async () => {
    const channel = await channelOf('cause-two', ['forge', 'sentry']);
    const run = await startIdleRun('forge');
    const first = await personAsks('forge', 'Check the retries.');
    const second = await personAsks('forge', 'And the timeouts.');
    expect(await pull(run)).toHaveLength(2);
    const both = await post(run, { content: 'Retries and timeouts?', target: channel.target });
    expect(await readCause(both.id)).toMatchObject({ asked_message_id: second.id });
    expect(await channelPostsOf(first)).toEqual([]);

    const later = await startIdleRun('forge');
    const only = await personAsks('forge', 'Check the queue depth.');
    await pull(later);
    const before = await post(later, { content: 'How deep is the queue?', target: channel.target });
    const added = await personAsks('forge', 'Also the dead letters.');
    await pull(later);
    const after = await post(later, { content: 'And dead letters?', target: channel.target });

    expect(await readCause(before.id)).toMatchObject({ asked_message_id: only.id });
    expect(await readCause(after.id)).toMatchObject({ asked_message_id: added.id });
});

test('a run woken from two chats records nothing', async () => {
    const channel = await channelOf('cause-chats', ['forge', 'sentry']);
    const run = await startIdleRun('forge');
    await personAsks('forge', 'Check the retries.');
    await personPosts(channel.chatId, 'Who owns the cron?');
    expect(await pull(run)).toHaveLength(2);
    const posted = await post(run, { content: 'Looking at both.', target: channel.target });
    expect(await readCause(posted.id)).toBeNull();
});

test('the message a run opened with counts, though the run never fetched it', async () => {
    const channel = await channelOf('cause-opening', ['forge', 'sentry']);
    await startIdleRun('forge');
    const asked = await personAsks('forge', 'Is the nightly job safe to move?');
    const { opening, run } = await openRun('forge');
    expect(opening.map(({ id }) => id)).toEqual([asked.id]);

    const question = await post(run, { content: 'What runs at night?', target: channel.target });
    expect(await readCause(question.id)).toEqual({
        asked_message_id: asked.id,
        attribution: 'inferred',
        kind: 'message',
    });
});

test('an older message read again does not hide the one the run opened with', async () => {
    const channel = await channelOf('cause-older', ['forge', 'sentry']);
    const older = await personPosts(channel.chatId, '@forge Is the cache warm?');
    await startIdleRun('forge');
    const asked = await personAsks('forge', 'Is the cache still needed?');
    const { run } = await openRun('forge');
    const reread = await fixture.post('/api/agent/events/visible', run, {
        composed: true,
        messages: [{ chatId: older.chatId, id: older.id, sequence: older.sequence }],
    });
    expect(reread.status).toBe(200);

    const question = await post(run, { content: 'Who reads it?', target: channel.target });
    expect(await readCause(question.id)).toMatchObject({ asked_message_id: asked.id });
});

test('reading the waking message again in the same run does not count it twice', async () => {
    const channel = await channelOf('cause-reread', ['forge', 'sentry']);
    const run = await startIdleRun('forge');
    const asked = await personAsks('forge', 'Is staging green?');
    await pull(run);
    const reread = await fixture.post('/api/agent/events/visible', run, {
        messages: [{ chatId: asked.chatId, id: asked.id, sequence: asked.sequence }],
    });
    expect(reread.status).toBe(200);
    expect(await pull(run)).toEqual([]);

    const question = await post(run, { content: 'Staging?', target: channel.target });
    expect(await readCause(question.id)).toMatchObject({ asked_message_id: asked.id });
});

test('the message that starts a channel records what the run opened with', async () => {
    await startIdleRun('forge');
    const asked = await personAsks('forge', 'Can the import move to 2?');
    const { run } = await openRun('forge');
    const started = await fixture.post('/api/agent/channels', run, {
        content: 'What runs around 2?',
        members: ['sentry'],
        name: 'cause-started',
        nonce: 'cause-started',
    });
    expect(started.status).toBe(200);
    const { message } = started.body as unknown as { message: { id: string } };
    expect(await readCause(message.id)).toMatchObject({ asked_message_id: asked.id });
});

test('--from names the message, by short or full id, when the run cannot be sure', async () => {
    const channel = await channelOf('cause-from', ['forge', 'sentry']);
    const run = await startIdleRun('forge');
    const first = await personAsks('forge', 'Check the retries.');
    const second = await personAsks('forge', 'And the timeouts.');
    await pull(run);

    const retries = await post(run, {
        content: 'Retries?',
        from: first.id.slice(4, 12),
        target: channel.target,
    });
    const timeouts = await post(run, {
        content: 'Timeouts?',
        from: second.id,
        target: channel.target,
    });

    expect(await readCause(retries.id)).toEqual({
        asked_message_id: first.id,
        attribution: 'explicit',
        kind: 'message',
    });
    expect(await readCause(timeouts.id)).toMatchObject({ asked_message_id: second.id });
    expect((await channelPostsOf(first)).map(({ messageId }) => messageId)).toEqual([retries.id]);
});

test('--from refuses a message the Captain cannot see, and refuses to sit beside --cause', async () => {
    const channel = await channelOf('cause-refused', ['forge', 'sentry']);
    const run = await startIdleRun('forge');
    const hidden = await personAsks('sentry', 'Only for Sentry.');

    const unseen = await post(run, {
        content: 'About that',
        from: hidden.id,
        target: channel.target,
    });
    expect(unseen.status).toBe(404);
    const both = await post(run, {
        cause: 'trf_1',
        content: 'Both',
        from: hidden.id,
        target: channel.target,
    });
    expect(both).toMatchObject({ code: 'INVALID_ARG', status: 400 });
    expect(both.message).toContain('not both');
    const transcript = await fixture.owner.trpc.chat.messages.query({
        chatId: channel.chatId,
        serverId: fixture.serverId,
    });
    expect(transcript.messages).toEqual([]);
});

test('an answer in the same chat records nothing outside a channel, and links nothing inside one', async () => {
    const channel = await channelOf('cause-same', ['forge', 'sentry']);
    const run = await startIdleRun('forge');
    await personAsks('forge', 'Quick one.');
    const [woke] = await pull(run);
    const answer = await post(run, { content: 'Done.', target: woke?.target ?? '' });
    expect(answer.status).toBe(200);
    expect(await readCause(answer.id)).toBeNull();

    const next = await startIdleRun('forge');
    const inChannel = await personPosts(channel.chatId, 'Who owns the cron?');
    await pull(next);
    const reply = await post(next, { content: 'I do.', target: channel.target });
    expect(await readCause(reply.id)).toMatchObject({ asked_message_id: inChannel.id });
    expect(await channelPostsOf(inChannel)).toEqual([]);
});

test('a message cause never shows as a reminder or trigger chip', async () => {
    const channel = await channelOf('cause-chip', ['forge', 'sentry']);
    const run = await startIdleRun('forge');
    await personAsks('forge', 'Ask Sentry about the alerts.');
    await pull(run);
    const question = await post(run, { content: 'Any alerts?', target: channel.target });

    const transcript = await fixture.owner.trpc.chat.messages.query({
        chatId: channel.chatId,
        serverId: fixture.serverId,
    });
    const shown = transcript.messages.find(({ id }) => id === question.id);
    expect(shown?.id).toBe(question.id);
    expect(shown?.cause ?? null).toBeNull();
});

async function channelPostsOf(message: { chatId: string; id: string }) {
    const transcript = await fixture.owner.trpc.chat.messages.query({
        chatId: message.chatId,
        serverId: fixture.serverId,
    });
    return transcript.messages.find(({ id }) => id === message.id)?.channelPosts ?? null;
}
