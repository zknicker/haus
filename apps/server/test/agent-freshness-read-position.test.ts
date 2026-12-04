import { afterAll, beforeAll, expect, test } from 'bun:test';
import { eq, sql } from 'drizzle-orm';
import { assertFreshAgentView } from '../src/agent-api/chat-freshness.ts';
import { readAgentHistory } from '../src/agent-api/message-history.ts';
import { prepareAgentSend } from '../src/agent-api/send-hold.ts';
import { recordExactMessagesServed } from '../src/agent-delivery/cursors.ts';
import type { ResolvedRunner } from '../src/computers/runner-credentials.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { agentsTable } from '../src/postgres/schema.ts';
import { postMessage, readPosition, readerRunner, seedReader } from './agent-read-fixture.ts';
import { startMigratedDatabase, type TestDatabase } from './postgres-cluster.ts';

let cluster: TestDatabase;
let connection: HausConnection;

beforeAll(async () => {
    cluster = await startMigratedDatabase();
    connection = await connectHausDatabase(cluster.databaseUrl);
});

afterAll(async () => {
    await connection?.close();
    await cluster?.stop();
});

test('a long channel read current in an earlier session neither holds a send nor stales a decision', async () => {
    const db = connection.db;
    const seed = await seedReader(db);
    const history: Array<{ chatId: string; id: string }> = [];
    for (let index = 0; index < 120; index += 1) {
        const posted = await postMessage(db, seed, {
            chatId: seed.channelId,
            content: `Earlier update ${index}`,
            recipient: true,
        });
        history.push({ chatId: seed.channelId, id: posted.id });
    }
    await recordExactMessagesServed(db, {
        agentId: seed.agentId,
        messages: history,
        runId: 'run_earlier_session',
        serverId: seed.serverId,
    });
    expect(await readPosition(db, seed, seed.channelId)).toBe(120);
    await rotateSession(seed.agentId);

    const runner = readerRunner(seed, 'run_rotated_session');
    const page = await readAgentHistory(db, runner, { limit: 50, target: '#product' });
    expect(page.messages).toHaveLength(50);
    await recordExactMessagesServed(db, {
        agentId: seed.agentId,
        messages: page.messages.map((message) => ({ chatId: message.chat_id, id: message.id })),
        runId: runner.runId,
        serverId: seed.serverId,
    });
    const unread = await readAgentHistory(db, runner, {
        limit: 50,
        target: '#product',
        unread: true,
    });
    expect(unread.messages).toEqual([]);

    await expect(assertFreshAgentView(db, runner, seed.channelId)).resolves.toBeUndefined();
    expect(await send(runner, seed.channelId, 'Caught up, here is my plan.')).toMatchObject({
        kind: 'send',
    });

    const newer = await postMessage(db, seed, {
        chatId: seed.channelId,
        content: 'Hold on, one change.',
        recipient: true,
    });
    const held = await send(runner, seed.channelId, 'Shipping it.');
    expect(held).toMatchObject({ kind: 'held', response: { newMessageCount: 1 } });
    if (held.kind !== 'held') {
        throw new Error('Expected a held send.');
    }
    expect(held.response.shownMessages.map((message) => message.id)).toEqual([newer.id]);
});

test('an --unread read that reaches the head clears the hold and the decision check', async () => {
    const db = connection.db;
    const seed = await seedReader(db);
    for (let index = 0; index < 90; index += 1) {
        await postMessage(db, seed, {
            chatId: seed.channelId,
            content: `Backlog ${index}`,
            recipient: true,
        });
    }
    const runner = readerRunner(seed, 'run_unread_catch_up');
    let page = await readAgentHistory(db, runner, { limit: 50, target: '#product', unread: true });
    while (page.has_more) {
        page = await readAgentHistory(db, runner, { limit: 50, target: '#product', unread: true });
    }
    expect(await readPosition(db, seed, seed.channelId)).toBe(90);

    await expect(assertFreshAgentView(db, runner, seed.channelId)).resolves.toBeUndefined();
    expect(await send(runner, seed.channelId, 'Read the backlog.')).toMatchObject({
        kind: 'send',
    });
});

let nonce = 0;

async function send(runner: ResolvedRunner, chatId: string, content: string) {
    nonce += 1;
    return await prepareAgentSend(connection.db, runner, chatId, {
        attachmentIds: [],
        content,
        continueAnyway: false,
        nonce: `read_position_${nonce}`,
        sendDraft: false,
    });
}

async function rotateSession(agentId: string) {
    await connection.db
        .update(agentsTable)
        .set({ sessionGeneration: sql`${agentsTable.sessionGeneration} + 1` })
        .where(eq(agentsTable.id, agentId));
}
