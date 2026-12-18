import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { ChatEngagementEvent } from '@haus/api';
import { attestAgentEvents, pullAgentEvents } from '../src/agent-api/inbox.ts';
import {
    announceRunEngagements,
    endChatEngagement,
    installChatEngagementProjector,
    subscribeToChatEngagements,
} from '../src/agent-delivery/chat-engagement-events.ts';
import {
    readActiveRunRequest,
    readChatEngagements,
} from '../src/agent-delivery/chat-engagement.ts';
import { recordExactMessagesServed } from '../src/agent-delivery/cursors.ts';
import { createCaptainChat } from '../src/chats/captain-chat.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { chatMessagesTable } from '../src/postgres/schema.ts';
import { addPeer, agentPost, post, settledSummary, wakeOn } from './chat-engagement-harness.ts';
import { startMigratedDatabase, type TestDatabase } from './postgres-cluster.ts';

let cluster: TestDatabase;
let connection: HausConnection;
let uninstall: () => void;
const settleWork: Promise<unknown>[] = [];
const events: ChatEngagementEvent[] = [];
const feed = new AbortController();

beforeAll(async () => {
    cluster = await startMigratedDatabase();
    connection = await connectHausDatabase(cluster.databaseUrl);
    uninstall = installChatEngagementProjector(connection.db, {
        run: (_operation, work) => {
            const claim = work().then(() => undefined);
            settleWork.push(claim);
            return claim;
        },
    });
    void (async () => {
        for await (const event of subscribeToChatEngagements(feed.signal)) {
            events.push(event);
        }
    })().catch(() => undefined);
});

afterAll(async () => {
    feed.abort();
    uninstall?.();
    await connection?.close();
    await cluster?.stop();
});

async function drained() {
    await Promise.all(settleWork);
    await new Promise((resolve) => setTimeout(resolve, 0));
}

function eventsFor(runId: string) {
    return events
        .filter((event) => event.runId === runId)
        .map((event) =>
            event.type === 'chat.engagement.ended'
                ? { chatId: event.chatId, reason: event.reason, type: 'ended' }
                : { chatId: event.chatId, type: 'started' }
        );
}

async function compose(
    runner: { agentId: string; runId: string; serverId: string },
    messages: Array<{ chatId: string; id: string; sequence: number }>
) {
    await attestAgentEvents(connection.db, runner as never, messages, { composed: true });
    await announceRunEngagements(connection.db, runner);
    await drained();
}

test('a composed receipt starts engagement, and a resend reproduces it without a second start', async () => {
    const { runner, seed, wakeMessage } = await wakeOn(connection.db);

    await compose(runner, [wakeMessage]);
    expect(eventsFor(runner.runId)).toEqual([{ chatId: seed.channelId, type: 'started' }]);
    const first = await readChatEngagements(connection.db, {
        chatId: seed.channelId,
        serverId: seed.serverId,
    });
    expect(first).toMatchObject([{ agentId: seed.agentId, runId: runner.runId }]);

    await compose(runner, [wakeMessage]);
    expect(eventsFor(runner.runId)).toHaveLength(1);
    expect(
        await readChatEngagements(connection.db, {
            chatId: seed.channelId,
            serverId: seed.serverId,
        })
    ).toEqual(first);
});

test('a sole-addressed cold wake drains its message and engages at turn start', async () => {
    const { runner, seed, start, wakeMessage } = await wakeOn(
        connection.db,
        'Can you check the deploy?',
        'sole'
    );
    expect(start?.drainItemIds).toEqual([wakeMessage.id]);

    await compose(runner, [wakeMessage]);
    expect(eventsFor(runner.runId)).toEqual([{ chatId: seed.channelId, type: 'started' }]);
});

test('a mid-turn pull starts engagement in the Chat it read', async () => {
    const { delivery, runner, seed, wakeMessage } = await wakeOn(connection.db);
    await compose(runner, [wakeMessage]);
    const news = await post(
        connection.db,
        seed,
        delivery,
        seed.captainChatId,
        'Quick question for you.'
    );

    const pulled = await pullAgentEvents(connection.db, runner as never);
    expect(pulled.messages.map((row) => row.message.id)).toContain(news.id);
    await announceRunEngagements(connection.db, runner);
    await drained();

    expect(eventsFor(runner.runId)).toEqual([
        { chatId: seed.channelId, type: 'started' },
        { chatId: seed.captainChatId, type: 'started' },
    ]);
});

async function engagedChats(seed: { channelId: string; captainChatId: string; serverId: string }) {
    const engaged: string[] = [];
    for (const chatId of [seed.channelId, seed.captainChatId]) {
        const rows = await readChatEngagements(connection.db, { chatId, serverId: seed.serverId });
        engaged.push(...rows.map((row) => row.chatId));
    }
    return engaged;
}

async function engageChannelAndDm() {
    const woken = await wakeOn(connection.db);
    await compose(woken.runner, [woken.wakeMessage]);
    const question = await post(
        connection.db,
        woken.seed,
        woken.delivery,
        woken.seed.captainChatId,
        'Quick question for you.'
    );
    await compose(woken.runner, [question]);
    return woken;
}

test('an interim send without --done keeps the Chat engaged', async () => {
    const { runner, seed } = await engageChannelAndDm();

    await agentPost(connection.db, seed, seed.channelId, seed.agentId, { runId: runner.runId });
    await drained();

    expect(eventsFor(runner.runId).filter((event) => event.type === 'ended')).toEqual([]);
    expect(await engagedChats(seed)).toEqual([seed.channelId, seed.captainChatId]);
});

test('a --done send ends only its own Chat, at once, and a later read restarts it', async () => {
    const { delivery, runner, seed } = await engageChannelAndDm();
    await agentPost(connection.db, seed, seed.channelId, seed.agentId, { runId: runner.runId });

    await agentPost(connection.db, seed, seed.channelId, seed.agentId, {
        completesReply: true,
        runId: runner.runId,
    });
    endChatEngagement(runner, seed.channelId);
    await drained();

    expect(eventsFor(runner.runId)).toEqual([
        { chatId: seed.channelId, type: 'started' },
        { chatId: seed.captainChatId, type: 'started' },
        { chatId: seed.channelId, reason: 'sent', type: 'ended' },
    ]);
    expect(await engagedChats(seed)).toEqual([seed.captainChatId]);

    const followUp = await post(
        connection.db,
        seed,
        delivery,
        seed.channelId,
        'Also the staging one?'
    );
    await compose(runner, [followUp]);
    expect(eventsFor(runner.runId).at(-1)).toEqual({ chatId: seed.channelId, type: 'started' });
});

test('settlement ends the Chats a --done send left, including ones with interim posts', async () => {
    const { delivery, runner, seed } = await engageChannelAndDm();
    await agentPost(connection.db, seed, seed.captainChatId, seed.agentId, { runId: runner.runId });
    await agentPost(connection.db, seed, seed.channelId, seed.agentId, {
        completesReply: true,
        runId: runner.runId,
    });
    endChatEngagement(runner, seed.channelId);

    await delivery.onTurnSettled(seed.computerId, settledSummary(seed.agentId, runner.runId));
    await drained();

    expect(eventsFor(runner.runId).filter((event) => event.type === 'ended')).toEqual([
        { chatId: seed.channelId, reason: 'sent', type: 'ended' },
        { chatId: seed.captainChatId, reason: 'settled', type: 'ended' },
    ]);
    expect(await engagedChats(seed)).toEqual([]);
});

test('settlement ends every engaged Chat, as settled or interrupted', async () => {
    const completed = await wakeOn(connection.db);
    await compose(completed.runner, [completed.wakeMessage]);
    await completed.delivery.onTurnSettled(
        completed.seed.computerId,
        settledSummary(completed.seed.agentId, completed.runner.runId)
    );
    await drained();
    expect(eventsFor(completed.runner.runId).at(-1)).toEqual({
        chatId: completed.seed.channelId,
        reason: 'settled',
        type: 'ended',
    });
    expect(
        await readChatEngagements(connection.db, {
            chatId: completed.seed.channelId,
            serverId: completed.seed.serverId,
        })
    ).toEqual([]);

    const stopped = await wakeOn(connection.db);
    await compose(stopped.runner, [stopped.wakeMessage]);
    await stopped.delivery.stop({ agentId: stopped.seed.agentId, serverId: stopped.seed.serverId });
    await drained();
    expect(eventsFor(stopped.runner.runId).at(-1)).toEqual({
        chatId: stopped.seed.channelId,
        reason: 'interrupted',
        type: 'ended',
    });
    await announceRunEngagements(connection.db, stopped.runner);
    await drained();
    expect(eventsFor(stopped.runner.runId).at(-1)?.type).toBe('ended');
});

test('a message that wants no reply still engages while the run has read it', async () => {
    const { runner, seed, wakeMessage } = await wakeOn(connection.db, 'Hello everyone! GM');
    await compose(runner, [wakeMessage]);
    expect(eventsFor(runner.runId)).toEqual([{ chatId: seed.channelId, type: 'started' }]);
});

test('Agent-authored messages and messages older than the last send never engage', async () => {
    const { runner, seed, wakeMessage } = await wakeOn(connection.db);
    await agentPost(connection.db, seed, seed.channelId);
    await compose(runner, [wakeMessage]);
    expect(eventsFor(runner.runId)).toEqual([]);

    const peerAgentId = await addPeer(connection.db, seed);
    const peer = await agentPost(connection.db, seed, seed.captainChatId, peerAgentId);
    await compose(runner, [peer]);
    expect(eventsFor(runner.runId)).toEqual([]);
});

test("a legacy receipt in another Captain's chat cannot show the reader typing there", async () => {
    const { runner, seed, wakeMessage } = await wakeOn(connection.db);
    await compose(runner, [wakeMessage]);
    const chatId = await createCaptainChat(connection.db, {
        agentId: await addPeer(connection.db, seed),
        ownerUserId: null,
        serverId: seed.serverId,
    });
    const question = { chatId, id: createOpaqueId('msg'), sequence: 1 };
    await connection.db.insert(chatMessagesTable).values({
        ...question,
        authorUserId: seed.userId,
        content: 'Can you check this?',
        nonce: createOpaqueId('nonce'),
        serverId: seed.serverId,
    });
    await recordExactMessagesServed(connection.db, { ...runner, messages: [question] });
    await announceRunEngagements(connection.db, runner);
    await drained();
    expect(eventsFor(runner.runId)).toEqual([{ chatId: seed.channelId, type: 'started' }]);
    expect(await readChatEngagements(connection.db, { chatId, serverId: seed.serverId })).toEqual(
        []
    );
    expect((await readActiveRunRequest(connection.db, runner))?.id).toBe(wakeMessage.id);
});
