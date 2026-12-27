import { expect, test } from 'bun:test';
import { channelRoundsFixture } from './channel-rounds.fixture.ts';

const rounds = channelRoundsFixture();
const {
    askIn,
    askSentry,
    channelOf,
    itemsOf,
    personAsks,
    personPosts,
    post,
    pull,
    readCause,
    reply,
    startIdleRun,
    startRun,
    waysBack,
} = rounds;

test('an inline reply to a question carries the way back to the person who asked', async () => {
    const { asked, channel, question } = await askSentry('back-inline', 'Why do retries double?');

    const sentry = await startRun('sentry');
    expect(await pull(sentry)).toEqual([
        { askedIn: null, id: question.id, target: '#back-inline' },
    ]);
    const answer = await post(sentry, {
        content: 'The key is per attempt.',
        replyToMessageId: question.id,
        target: channel.target,
    });

    const askedIn = { messageId: asked.id, target: rounds.forgeChat };
    expect(await itemsOf('forge', answer.id)).toMatchObject([{ askedIn, id: answer.id }]);
    expect(await itemsOf('zero', answer.id)).toHaveLength(1);
    expect((await itemsOf('zero', answer.id))[0]).not.toHaveProperty('askedIn');
});

test('a fresh message from a run the question woke carries it too, when the asker reads mid-turn', async () => {
    const { asked, channel, question } = await askSentry('back-fresh', 'Is the cron still on?');
    const sentry = await startRun('sentry');
    expect((await pull(sentry)).map(({ id }) => id)).toEqual([question.id]);
    const answer = await post(sentry, { content: 'It is off.', target: channel.target });

    expect(await pull(await startRun('forge'))).toEqual([
        {
            askedIn: { messageId: asked.id, target: rounds.forgeChat },
            id: answer.id,
            target: channel.target,
        },
    ]);
    expect(await pull(await startRun('zero'))).toEqual([
        { askedIn: null, id: question.id, target: channel.target },
        { askedIn: null, id: answer.id, target: channel.target },
    ]);
});

test('a fresh message from a run woken from two chats has no way back; --from restores it', async () => {
    const { asked, channel, question } = await askSentry('back-two', 'Did the deploy finish?');
    await personAsks('sentry', 'Also look at the disk.');
    const sentry = await startRun('sentry');
    expect(await pull(sentry)).toHaveLength(2);
    const unsure = await post(sentry, { content: 'Looking.', target: channel.target });
    const named = await post(sentry, {
        content: 'It finished at noon.',
        from: question.id,
        target: channel.target,
    });

    expect(await waysBack(await startRun('forge'))).toEqual([
        [unsure.id, null],
        [named.id, asked.id],
    ]);
});

test('two askers in one channel each get the way back for their own question only', async () => {
    const channel = await channelOf('back-askers', ['forge', 'zero', 'sentry']);
    const fromForge = await askIn(channel, 'forge', 'How many retries?');
    const fromZero = await askIn(channel, 'zero', 'How long is the timeout?');
    const sentry = await startIdleRun('sentry');
    const retries = await post(sentry, {
        content: 'Three.',
        replyToMessageId: fromForge.question.id,
        target: channel.target,
    });
    const timeout = await post(sentry, {
        content: 'Thirty seconds.',
        replyToMessageId: fromZero.question.id,
        target: channel.target,
    });

    expect(await waysBack(await startRun('forge'))).toEqual([
        [fromZero.question.id, null],
        [retries.id, fromForge.asked.id],
        [timeout.id, null],
    ]);
    expect(await waysBack(await startRun('zero'))).toEqual([
        [retries.id, null],
        [timeout.id, fromZero.asked.id],
    ]);
});

test('the way back stays through a back and forth and stops once the asker answers with --done', async () => {
    const { asked, channel, question } = await askSentry('back-done', 'Which key is stale?');
    const first = await reply('sentry', channel, question.id, 'Which environment?');
    const forge = await startRun('forge');
    expect(await waysBack(forge)).toEqual([[first.id, asked.id]]);

    await post(forge, {
        content: 'Production.',
        replyToMessageId: first.id,
        target: channel.target,
    });
    await post(forge, {
        content: 'Still checking with Sentry.',
        replyToMessageId: asked.id,
        target: rounds.forgeChat,
    });
    const second = await reply('sentry', channel, question.id, 'The billing key.');
    const answering = await startRun('forge');
    expect(await waysBack(answering)).toEqual([[second.id, asked.id]]);

    const done = await post(answering, {
        content: 'The billing key is stale.',
        done: true,
        replyToMessageId: asked.id,
        target: rounds.forgeChat,
    });
    expect(done.status).toBe(200);
    const late = await reply('sentry', channel, question.id, 'And the staging one.');
    expect(await waysBack(await startRun('forge'))).toEqual([[late.id, null]]);
});

test('three rounds of questions keep the way back, however each reply is posted', async () => {
    const { asked, channel } = await askSentry('back-rounds', 'Why is the export slow?');
    for (const [answer, followUp] of [
        ['Which export?', 'The nightly one.'],
        ['Since when?', 'Since Tuesday.'],
        ['The index is missing.', 'On which table?'],
    ] as const) {
        const sentry = await startRun('sentry');
        await pull(sentry);
        const replied = await post(sentry, { content: answer, target: channel.target });
        const forge = await startRun('forge');
        expect(await waysBack(forge)).toEqual([[replied.id, asked.id]]);
        const asks = await post(forge, { content: followUp, target: channel.target });
        expect(await readCause(asks.id)).toMatchObject({
            asked_message_id: asked.id,
            attribution: 'inferred',
        });
    }
});

test('a counter-question keeps the asker’s way back and never gives the other Captain one', async () => {
    const { asked, channel, question } = await askSentry('back-counter', 'Is the backup good?');
    const counter = await reply('sentry', channel, question.id, 'Which one, daily or weekly?');
    const forge = await startRun('forge');
    expect(await waysBack(forge)).toEqual([[counter.id, asked.id]]);
    const clarified = await post(forge, {
        content: 'The weekly one.',
        replyToMessageId: counter.id,
        target: channel.target,
    });

    const sentry = await startRun('sentry');
    expect(await waysBack(sentry)).toEqual([[clarified.id, null]]);
    const answer = await post(sentry, { content: 'It restores.', target: channel.target });
    expect(await waysBack(await startRun('forge'))).toEqual([[answer.id, asked.id]]);
});

test('two Captains answering in one turn lead back once, under the newest, and so does the follow-up', async () => {
    const { asked, channel, question } = await askSentry('back-pair', 'Who touched the DNS?');
    const fromSentry = await reply('sentry', channel, question.id, 'Not me.');
    const fromZero = await reply('zero', channel, question.id, 'I did, on Monday.');
    const forge = await startRun('forge');
    expect(await waysBack(forge)).toEqual([
        [fromSentry.id, null],
        [fromZero.id, asked.id],
    ]);

    const followUp = await post(forge, { content: 'Which record?', target: channel.target });
    expect(await readCause(followUp.id)).toMatchObject({ asked_message_id: asked.id });
    const answer = await reply('zero', channel, followUp.id, 'The apex one.');
    expect(await waysBack(await startRun('forge'))).toEqual([[answer.id, asked.id]]);
});

test('an exchange after --done leads back to nobody', async () => {
    const { asked, channel, question } = await askSentry('back-after', 'Is the queue empty?');
    const answer = await reply('sentry', channel, question.id, 'It is.');
    const forge = await startRun('forge');
    await pull(forge);
    await post(forge, {
        content: 'The queue is empty.',
        done: true,
        replyToMessageId: asked.id,
        target: rounds.forgeChat,
    });
    const aside = await post(forge, { content: 'Thanks. Since when?', target: channel.target });

    expect(await readCause(aside.id)).toMatchObject({ asked_message_id: answer.id });
    const late = await reply('sentry', channel, aside.id, 'Since noon.');
    expect(await waysBack(await startRun('forge'))).toEqual([[late.id, null]]);
});

test('answers to two asks from one chat each lead back, and the next question follows the newest', async () => {
    const channel = await channelOf('back-people', ['forge', 'sentry']);
    const first = await askIn(channel, 'forge', 'Is the cache warm?');
    const second = await askIn(channel, 'forge', 'Is the disk full?');
    const cache = await reply('sentry', channel, first.question.id, 'It is warm.');
    const disk = await reply('sentry', channel, second.question.id, 'It is half full.');
    const forge = await startRun('forge');
    expect(await waysBack(forge)).toEqual([
        [cache.id, first.asked.id],
        [disk.id, second.asked.id],
    ]);

    const next = await post(forge, { content: 'Thanks, both help.', target: channel.target });
    expect(await readCause(next.id)).toMatchObject({ asked_message_id: second.asked.id });
});

test('a question asked for no person has no way back, and neither does the person’s own reply', async () => {
    const channel = await channelOf('back-none', ['forge', 'sentry']);
    const unasked = await post(await startIdleRun('forge'), {
        content: 'Anyone seen the build?',
        target: channel.target,
    });
    const answer = await reply('sentry', channel, unasked.id, 'It is green.');
    expect(await waysBack(await startRun('forge'))).toEqual([[answer.id, null]]);

    const { question } = await askIn(channel, 'forge', 'Is the build green?');
    const own = await personPosts(channel.chatId, 'It is, I checked.', question.id);
    expect(await waysBack(await startRun('forge'))).toEqual([[own.id, null]]);
});
