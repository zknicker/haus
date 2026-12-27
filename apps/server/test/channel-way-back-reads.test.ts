import { expect, test } from 'bun:test';
import { channelRoundsFixture } from './channel-rounds.fixture.ts';
import { crewTasks } from './crew-task.fixture.ts';

const rounds = channelRoundsFixture();
const {
    askIn,
    askSentry,
    channelOf,
    fixture,
    personAsks,
    personPosts,
    post,
    pull,
    read,
    readCause,
    reply,
    sendToTask,
    startIdleRun,
    startRun,
    waysBack,
} = rounds;

test('the way back shows when the asker reads the channel, and when a post of theirs is held', async () => {
    const { asked, channel, question } = await askSentry('back-read', 'Is the index built?');
    const forge = await startRun('forge');
    await pull(forge);
    const answer = await reply('sentry', channel, question.id, 'Half of it.');
    const askedIn = { messageId: asked.id, target: rounds.forgeChat };

    const held = await post(forge, { content: 'Any news?', target: channel.target });
    expect(held.state).toBe('held');
    expect(held.shown).toEqual([{ askedIn, id: answer.id }]);
    expect(await read(forge, channel.target)).toEqual([
        { askedIn: null, id: question.id },
        { askedIn, id: answer.id },
    ]);
    expect(await read(await startRun('zero'), channel.target)).toEqual([
        { askedIn: null, id: question.id },
        { askedIn: null, id: answer.id },
    ]);
});

test('a held post keeps who asked for it and that it was the finished answer', async () => {
    const channel = await channelOf('back-held', ['forge', 'sentry', 'zero']);
    await startIdleRun('sentry');
    await startIdleRun('zero');
    const { asked } = await askIn(channel, 'forge', 'Is the mirror fresh?');
    const again = await startIdleRun('forge');
    const second = await personAsks('forge', 'And the archive?');
    await pull(again);
    const zero = await startIdleRun('zero');
    await post(zero, { content: 'Mirror job is mine, by the way.', target: channel.target });
    const held = await post(again, {
        content: 'Is the archive fresh?',
        done: true,
        target: channel.target,
    });
    expect(held.state).toBe('held');
    const sent = await post(again, { sendDraft: true, target: channel.target });
    expect(sent.state).toBe('sent');
    expect(second.id).not.toBe(asked.id);
    expect(await readCause(sent.id)).toMatchObject({
        asked_message_id: second.id,
        attribution: 'inferred',
    });
    const [saved] = (await fixture.harness.sql`
        select completes_reply from chat_messages where id = ${sent.id}
    `) as { completes_reply: boolean }[];
    expect(saved).toEqual({ completes_reply: true });
});

test('an inline reply names its own question, whatever else woke the one who answers', async () => {
    const channel = await channelOf('back-parent', ['forge', 'sentry', 'zero']);
    await startIdleRun('sentry');
    const first = await askIn(channel, 'forge', 'Is the cache warm?');
    const second = await askIn(channel, 'zero', 'Is the disk full?');
    const sentry = await startRun('sentry');
    await pull(sentry);
    const answer = await post(sentry, {
        content: 'The cache is warm.',
        from: second.question.id,
        replyToMessageId: first.question.id,
        target: channel.target,
    });

    expect((await waysBack(await startRun('forge'))).at(-1)).toEqual([answer.id, first.asked.id]);
    expect((await waysBack(await startRun('zero'))).at(-1)).toEqual([answer.id, null]);
});

test('the person clarifying in the channel keeps the link to what they first asked', async () => {
    const { asked, channel, question } = await askSentry('back-clarify', 'Is the report late?');
    const forge = await startIdleRun('forge');
    const clarified = await personPosts(channel.chatId, 'I mean the weekly one.', question.id);
    expect(await waysBack(forge)).toEqual([[clarified.id, null]]);

    const followUp = await post(forge, { content: 'The weekly one?', target: channel.target });
    expect(await readCause(followUp.id)).toMatchObject({ asked_message_id: asked.id });
    const answer = await reply('sentry', channel, followUp.id, 'It is on time.');
    expect(await waysBack(await startRun('forge'))).toEqual([[answer.id, asked.id]]);
});

test('a Captain who took a question to another channel is led back to the Captain who asked', async () => {
    const { channel, question } = await askSentry('back-chain', 'Is the certificate valid?');
    const elsewhere = await channelOf('back-chain-aside', ['sentry', 'zero']);
    const sentry = await startRun('sentry');
    await pull(sentry);
    const passedOn = await post(sentry, { content: 'Valid?', target: elsewhere.target });
    const answer = await reply('zero', elsewhere, passedOn.id, 'Until March.');

    const answering = await startRun('sentry');
    expect(await pull(answering)).toEqual([
        {
            askedIn: { messageId: question.id, target: channel.target },
            id: answer.id,
            target: elsewhere.target,
        },
    ]);
    await post(answering, { content: 'Until March.', done: true, target: channel.target });
    const late = await reply('zero', elsewhere, passedOn.id, 'March 4th.');
    expect(await waysBack(await startRun('sentry'))).toEqual([[late.id, null]]);
});

test('--done without --reply-to answers the chat; a reply to a later message does not', async () => {
    const { asked, channel, question } = await askSentry('back-any', 'Is the feed live?');
    const nudge = await personAsks('forge', 'Any update?');
    const forge = await startIdleRun('forge');
    await post(forge, {
        content: 'Still waiting on Sentry.',
        done: true,
        replyToMessageId: nudge.id,
        target: rounds.forgeChat,
    });
    const answer = await reply('sentry', channel, question.id, 'It is live.');
    const answering = await startRun('forge');
    expect(await waysBack(answering)).toEqual([[answer.id, asked.id]]);

    await post(answering, { content: 'It is live.', done: true, target: rounds.forgeChat });
    const late = await reply('sentry', channel, question.id, 'Since noon.');
    expect(await waysBack(await startRun('forge'))).toEqual([[late.id, null]]);
});

test('an answer to a question asked from a Task points at that Task', async () => {
    const channel = await channelOf('back-task', ['forge', 'sentry']);
    const captain = await startIdleRun('forge');
    const task = await crewTasks(fixture, () => captain).startCrew('Rotate the keys');
    const asked = await personPosts(task.chatId, '@forge which keys are stale?');
    const question = await post(await startIdleRun('forge'), {
        content: 'Which keys are stale?',
        from: asked.id,
        target: channel.target,
    });
    const answer = await reply('sentry', channel, question.id, 'Two of them.');

    expect(await pull(await startRun('forge'))).toEqual([
        {
            askedIn: { messageId: asked.id, target: `task:${task.shortId}` },
            id: answer.id,
            target: channel.target,
        },
    ]);
    const answering = await startIdleRun('forge');
    await sendToTask(answering, task.shortId, 'Still checking.', false);
    const more = await reply('sentry', channel, question.id, 'Checking a third.');
    expect(await waysBack(await startRun('forge'))).toEqual([[more.id, asked.id]]);
    await sendToTask(await startRun('forge'), task.shortId, 'Two are stale.', true);
    const late = await reply('sentry', channel, question.id, 'Make that three.');
    expect(await waysBack(await startRun('forge'))).toEqual([[late.id, null]]);
});
