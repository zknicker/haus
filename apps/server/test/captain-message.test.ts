import { expect, test } from 'bun:test';
import { messageCreatedTopic } from '../src/realtime/topics.ts';
import { channelAskFixture } from './channel-ask.fixture.ts';
import { captureTopic } from './realtime-capture.ts';

const ask = channelAskFixture();
const { agents, fixture, personAsks, post, pull, readCause, startIdleRun, startRun } = ask;

test('a Captain asks another in its chat, hears back in its own, and still owes the person', async () => {
    await startIdleRun('sentry');
    const forge = await startIdleRun('forge');
    const asked = await personAsks('forge', 'Did last night’s backup finish?');
    await pull(forge);

    const created = captureTopic(messageCreatedTopic);
    const question = await post(forge, {
        content: 'Did last night’s backup finish?',
        target: 'captain:@sentry',
    });
    expect(question).toMatchObject({ state: 'sent', status: 200 });
    expect(await created.next((event) => event.messageId === question.id)).toMatchObject({
        asked: { chatId: asked.chatId, messageId: asked.id },
        betweenCaptains: true,
        conversationKind: 'captain',
    });

    const sentryChat = await chatOf('sentry');
    expect(sentryChat.unreadCount).toBe(0);
    expect(await messageIn(asked.chatId, asked.id)).toMatchObject({
        channelPosts: [
            {
                captain: {
                    agentId: agents.sentry,
                    content: expect.any(String),
                    createdAt: expect.any(String),
                },
                channelName: 'sentry',
                chatId: sentryChat.id,
                messageId: question.id,
            },
        ],
    });
    expect(await messageIn(sentryChat.id, question.id)).toMatchObject({
        sentFrom: { chatId: asked.chatId, messageId: asked.id },
    });

    const sentry = await startRun('sentry');
    expect(await pull(sentry)).toEqual([
        { askedIn: null, id: question.id, target: 'captain:@forge' },
    ]);
    expect(
        await post(sentry, {
            content: 'Yes, at 7:42.',
            done: true,
            replyToMessageId: question.id,
            target: 'captain:@sentry',
        })
    ).toMatchObject({ status: 404 });
    const answer = await post(sentry, {
        content: 'Yes, at 7:42.',
        done: true,
        replyToMessageId: question.id,
        target: 'captain:@forge',
    });
    expect(answer).toMatchObject({ state: 'sent', status: 200 });
    expect(await created.next((event) => event.messageId === answer.id)).toMatchObject({
        betweenCaptains: true,
        chatId: asked.chatId,
    });
    created.stop();
    expect(await readCause(answer.id)).toMatchObject({ asked_message_id: question.id });
    expect(await messageIn(asked.chatId, answer.id)).toMatchObject({
        reply: null,
        sentFrom: { chatId: sentryChat.id, messageId: question.id },
    });
    expect((await chatOf('forge')).unreadCount).toBe(0);

    expect(await pull(forge)).toEqual([
        {
            askedIn: { messageId: asked.id, target: 'captain:@forge' },
            id: answer.id,
            target: 'captain:@sentry',
        },
    ]);
    const told = await post(forge, {
        content: 'Yes, it finished at 7:42.',
        done: true,
        replyToMessageId: asked.id,
        target: 'captain:@forge',
    });
    expect(told.status).toBe(200);
    expect((await chatOf('forge')).unreadCount).toBe(1);

    const later = await startIdleRun('sentry');
    const extra = await post(later, {
        content: 'The off-site copy is up too.',
        replyToMessageId: question.id,
        target: 'captain:@forge',
    });
    expect(await pull(await startRun('forge'))).toEqual([
        { askedIn: null, id: extra.id, target: 'captain:@sentry' },
    ]);
});

test('the person stays remembered while two Captains go back and forth', async () => {
    const forge = await startIdleRun('forge');
    const asked = await personAsks('forge', 'Can the old backups go?');
    await pull(forge);
    const question = await post(forge, {
        content: 'Can the old backups go?',
        target: 'captain:@sentry',
    });
    const sentry = await startIdleRun('sentry');
    const doubt = await post(sentry, {
        content: 'Which ones?',
        replyToMessageId: question.id,
        target: 'captain:@forge',
    });
    const again = await startRun('forge');
    const waiting = { messageId: asked.id, target: 'captain:@forge' };
    expect(await pull(again)).toEqual([
        { askedIn: waiting, id: doubt.id, target: 'captain:@sentry' },
    ]);
    const detail = await post(again, {
        content: 'The ones from November.',
        replyToMessageId: doubt.id,
        target: 'captain:@sentry',
    });
    expect(await readCause(detail.id)).toMatchObject({ asked_message_id: asked.id });
    const answer = await post(await startIdleRun('sentry'), {
        content: 'Yes, those can go.',
        done: true,
        replyToMessageId: detail.id,
        target: 'captain:@forge',
    });
    expect(await pull(await startRun('forge'))).toEqual([
        { askedIn: waiting, id: answer.id, target: 'captain:@sentry' },
    ]);
});

test('a reply in another Captain’s chat answers only what that Captain sent', async () => {
    const forge = await startIdleRun('forge');
    const asked = await personAsks('forge', 'Is the disk full?');
    await pull(forge);
    const misplaced = await post(forge, {
        content: 'Is the disk full?',
        replyToMessageId: asked.id,
        target: 'captain:@sentry',
    });
    expect(misplaced.status).toBe(400);
});

test('finishing something else does not finish what another Captain asked', async () => {
    const forge = await startIdleRun('forge');
    const question = await post(forge, {
        content: 'Is the old router still reachable?',
        target: 'captain:@sentry',
    });
    const sentry = await startRun('sentry');
    await pull(sentry);
    await post(sentry, { content: 'Is it still reachable?', target: 'captain:@zero' });
    await post(sentry, { content: 'Weekly check done.', done: true, target: 'captain:@sentry' });
    const zero = await startRun('zero');
    await pull(zero);
    const answer = await post(zero, {
        content: 'No, it’s off.',
        target: 'captain:@sentry',
    });
    expect(await pull(await startRun('sentry'))).toEqual([
        {
            askedIn: { messageId: question.id, target: 'captain:@forge' },
            id: answer.id,
            target: 'captain:@zero',
        },
    ]);
});

test('a Captain cannot read the chat it sends to', async () => {
    const run = await startIdleRun('forge');
    const url = new URL('/api/agent/history', fixture.harness.url);
    url.searchParams.set('target', 'captain:@sentry');
    const response = await fetch(url, { headers: { authorization: `Bearer ${run.token}` } });
    expect(response.status).toBe(404);
    expect(await response.text()).toContain('Only @sentry reads that chat.');
});

async function chatOf(handle: string) {
    const chats = await fixture.owner.trpc.chat.list.query({ serverId: fixture.serverId });
    const chat = chats.find(({ peerAgentId }) => peerAgentId === agents[handle]);
    if (!chat) {
        throw new Error(`No chat for ${handle}.`);
    }
    return chat;
}

async function messageIn(chatId: string, messageId: string) {
    const { messages } = await fixture.owner.trpc.chat.messages.query({
        chatId,
        serverId: fixture.serverId,
    });
    return messages.find(({ id }) => id === messageId);
}
