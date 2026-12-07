import { afterAll, beforeAll, expect, test } from 'bun:test';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { createHausClient, type HausClient } from './haus-client.ts';
import {
    type DecisionPlace as Place,
    decisionOptions as options,
    seedDecisionPlace,
    seedOpenDecision,
} from './haus-decisions.fixture.ts';
import { type HausServerHarness, startHausServerHarness } from './haus-server-harness.ts';
import { captureAllTopics, publishedKinds } from './realtime-capture.ts';
import { collectStream } from './realtime-stream.ts';

let harness: HausServerHarness;
let owner: HausClient;
let peer: HausClient;
let place: Place;

beforeAll(async () => {
    harness = await startHausServerHarness();
    owner = await signIn('user_decisions_owner', 'ada@haus.test');
    peer = await signIn('user_decisions_peer', 'bo@haus.test');
    place = await seedPlace('decisions-hq');
    const { token } = await owner.trpc.invitation.create.mutate({
        email: 'bo@haus.test',
        serverId: place.serverId,
    });
    await peer.trpc.invitation.accept.mutate({ token });
});

afterAll(async () => {
    owner.close();
    peer.close();
    await harness.close();
});

test('an option answer posts a decision-reply inline reply, closes it, and wakes the asker', async () => {
    const decision = await seedDecision(place, place.channelId, place.askerId);
    const realtime = captureAllTopics();
    const input = answerInput(decision.id, { kind: 'option' as const, optionIndex: 1 });

    const { message } = await owner.trpc.decision.answer.mutate(input);

    expect(message).toMatchObject({
        body: { kind: 'decision-reply', reply: { decisionId: decision.id, optionIndex: 1 } },
        chatId: place.channelId,
        content: options[1],
        reply: {
            parent: { decision: { question: 'Roll back the hoodie price?' } },
            parentMessageId: decision.messageId,
        },
    });
    expect(await readDecision(decision.id)).toEqual({
        answer_option_index: 1,
        close_message_id: message.id,
        status: 'answered',
    });
    expect(await publishedKinds(realtime, message.id)).toContain('message.created');
    expect(await publishedKinds(realtime, decision.messageId)).toContain('decision.changed');
    realtime.stop();
    expect(await inboxStates(place.askerId, message.id)).toEqual(['queued']);

    const replay = await owner.trpc.decision.answer.mutate(input);
    expect(replay).toMatchObject({ idempotent: true, message: { id: message.id } });

    const before = await messageCount(place.channelId);
    await expect(
        owner.trpc.decision.answer.mutate(answerInput(decision.id, { kind: 'text', text: 'No' }))
    ).rejects.toMatchObject({ data: { code: 'CONFLICT' } });
    expect(await messageCount(place.channelId)).toBe(before);
});

test('a text answer in a Captain chat and in a Task chat reaches the asker', async () => {
    const captain = await seedDecision(place, place.captainChatId, place.askerId);
    const text = { kind: 'text' as const, text: 'Ask Tiny, the shop is hers' };
    const captainAnswer = await owner.trpc.decision.answer.mutate(answerInput(captain.id, text));
    expect(captainAnswer.message).toMatchObject({
        body: { kind: 'decision-reply', reply: { optionIndex: null } },
        content: text.text,
    });
    expect(await readDecision(captain.id)).toMatchObject({
        answer_option_index: null,
        status: 'answered',
    });
    expect(await inboxStates(place.askerId, captainAnswer.message.id)).toEqual(['queued']);

    const task = await seedDecision(place, place.task.chatId, place.taskAgentId);
    const option = { kind: 'option' as const, optionIndex: 0 };
    const taskAnswer = await owner.trpc.decision.answer.mutate(answerInput(task.id, option));
    expect(await inboxStates(place.taskAgentId, taskAnswer.message.id)).toEqual(['queued']);
});

test('refuses non-addressees, unknown Decisions, and options out of range', async () => {
    const decision = await seedDecision(place, place.allChatId, place.askerId);
    const option = { kind: 'option' as const, optionIndex: 0 };
    await expect(
        peer.trpc.decision.answer.mutate(answerInput(decision.id, option))
    ).rejects.toMatchObject({ data: { code: 'FORBIDDEN' } });
    await expect(
        owner.trpc.decision.answer.mutate(answerInput('dcs_unknown000000000', option))
    ).rejects.toMatchObject({ data: { code: 'NOT_FOUND' } });
    await expect(
        owner.trpc.decision.answer.mutate(
            answerInput(decision.id, { kind: 'option', optionIndex: 3 })
        )
    ).rejects.toMatchObject({ data: { code: 'BAD_REQUEST' } });
    expect(await readDecision(decision.id)).toMatchObject({ status: 'open' });
});

test('an answer racing a withdraw: exactly one closes the Decision', async () => {
    const decision = await seedDecision(place, place.channelId, place.askerId);
    const before = await messageCount(place.channelId);
    const [answer, withdrawn] = await Promise.all([
        owner.trpc.decision.answer
            .mutate(answerInput(decision.id, { kind: 'option', optionIndex: 0 }))
            .then(
                () => 'answered',
                (error: { data?: { code?: string } }) => error.data?.code
            ),
        harness.sql`
            update decisions set status = 'withdrawn', closed_at = now()
            where id = ${decision.id} and status = 'open'
            returning id
        `,
    ]);
    const { status } = await readDecision(decision.id);
    if (answer === 'answered') {
        expect({ status, withdrawn: withdrawn.length }).toEqual({
            status: 'answered',
            withdrawn: 0,
        });
        expect(await messageCount(place.channelId)).toBe(before + 1);
    } else {
        expect({ answer, status, withdrawn: withdrawn.length }).toEqual({
            answer: 'CONFLICT',
            status: 'withdrawn',
            withdrawn: 1,
        });
        expect(await messageCount(place.channelId)).toBe(before);
    }
});

test('a plain inline reply leaves the Decision open', async () => {
    const decision = await seedDecision(place, place.channelId, place.askerId);
    const { message } = await owner.trpc.chat.send.mutate({
        chatId: place.channelId,
        content: options[0] ?? '',
        nonce: createOpaqueId('n'),
        replyToMessageId: decision.messageId,
        serverId: place.serverId,
    });
    expect(await readDecision(decision.id)).toMatchObject({ status: 'open' });
    const reply = await owner.trpc.chat.send.mutate({
        chatId: place.channelId,
        content: 'And one more thing',
        nonce: createOpaqueId('n'),
        replyToMessageId: message.id,
        serverId: place.serverId,
    });
    expect(reply.message.reply?.parent).not.toHaveProperty('decision');
    expect(reply.message.reply?.root.decision).toEqual({
        question: 'Roll back the hoodie price?',
    });
});

test('listOpen lists the viewer’s open Decisions in visible chats, oldest first', async () => {
    const list = await seedPlace('decisions-list');
    const task = await seedDecision(list, list.task.chatId, list.taskAgentId, '2026-12-01T09:00Z');
    const channel = await seedDecision(list, list.channelId, list.askerId, '2026-12-01T10:00Z');
    const captain = await seedDecision(list, list.captainChatId, list.askerId, '2026-12-01T08:00Z');
    await seedDecision(list, list.hiddenChatId, list.askerId, '2026-12-01T07:00Z');
    const answered = await seedDecision(list, list.allChatId, list.askerId, '2026-12-01T06:00Z');
    await owner.trpc.decision.answer.mutate(
        answerInput(answered.id, { kind: 'option', optionIndex: 0 }, list.serverId)
    );
    await harness.sql`
        update chats set deleted_at = now(), deleted_by_user_id = ${list.ownerUserId}
        where id = ${list.hiddenChatId}
    `;

    const open = await owner.trpc.decision.listOpen.query({ serverId: list.serverId });

    expect(open.map((row) => row.decision.id)).toEqual([captain.id, task.id, channel.id]);
    expect(open.map((row) => row.source)).toEqual([
        { chatId: list.captainChatId, kind: 'captain', name: 'Orbit' },
        {
            chatId: list.task.chatId,
            kind: 'task',
            name: 'Fix the checkout',
            taskShortId: list.task.shortId,
        },
        { chatId: list.channelId, kind: 'channel', name: 'decisions' },
    ]);
    expect(open[0]?.message).toMatchObject({ body: { kind: 'decision' }, id: captain.messageId });

    await harness.sql`
        delete from channel_participants
        where chat_id = ${list.channelId} and user_id = ${list.ownerUserId}
    `;
    const afterLeaving = await owner.trpc.decision.listOpen.query({ serverId: list.serverId });
    expect(afterLeaving.map((row) => row.decision.id)).toEqual([captain.id, task.id]);
});

test('onChanged reaches only members who can see the Decision’s chat', async () => {
    const stream = collectStream(peer.trpc.decision.onChanged, { serverId: place.serverId });
    await stream.started;
    const hidden = await seedDecision(place, place.channelId, place.askerId);
    const visible = await seedDecision(place, place.allChatId, place.askerId);
    const option = { kind: 'option' as const, optionIndex: 0 };
    await owner.trpc.decision.answer.mutate(answerInput(hidden.id, option));
    await owner.trpc.decision.answer.mutate(answerInput(visible.id, option));

    const event = await stream.next((candidate) => candidate.decisionId === visible.id);
    expect(event).toMatchObject({ change: 'closed', chatId: place.allChatId });
    expect(stream.events.map((candidate) => candidate.decisionId)).not.toContain(hidden.id);
    stream.stop();
});

async function signIn(subject: string, email: string) {
    harness.humans.setVerifiedEmails(subject, [email]);
    return createHausClient(harness, await harness.humans.mintSessionToken(subject));
}

async function seedPlace(slug: string) {
    return await seedDecisionPlace(harness, owner, { ownerSubject: 'user_decisions_owner', slug });
}

async function seedDecision(at: Place, chatId: string, askerId: string, createdAt?: string) {
    return await seedOpenDecision(harness, at, { askerId, chatId, createdAt });
}

function answerInput(
    decisionId: string,
    answer: { kind: 'option'; optionIndex: number } | { kind: 'text'; text: string },
    serverId = place.serverId
) {
    return { answer, decisionId, nonce: createOpaqueId('n'), serverId };
}

async function readDecision(id: string) {
    const [row] = (await harness.sql`
        select status, close_message_id, answer_option_index from decisions where id = ${id}
    `) as { answer_option_index: number | null; close_message_id: string | null; status: string }[];
    return row ?? { answer_option_index: null, close_message_id: null, status: 'missing' };
}

async function inboxStates(agentId: string, messageId: string) {
    const rows = (await harness.sql`
        select state from agent_inbox where agent_id = ${agentId} and dedupe_key = ${messageId}
    `) as { state: string }[];
    return rows.map((row) => row.state);
}

async function messageCount(chatId: string) {
    const [row] = (await harness.sql`
        select count(*)::int as count from chat_messages where chat_id = ${chatId}
    `) as { count: number }[];
    return row?.count ?? 0;
}
