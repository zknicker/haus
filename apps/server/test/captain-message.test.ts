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
                captainAgentId: agents.sentry,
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
