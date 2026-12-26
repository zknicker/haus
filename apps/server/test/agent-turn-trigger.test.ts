import { afterAll, beforeAll, expect, test } from 'bun:test';
import { randomBytes } from 'node:crypto';
import type { AgentCommand, AgentTurnSummary } from '@haus/api';
import { eq } from 'drizzle-orm';
import { AgentDelivery, type DeliveryTransport } from '../src/agent-delivery/delivery.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import {
    agentsTable,
    channelMembersTable,
    chatMessagesTable,
    chatsTable,
    computersTable,
    serverMembershipsTable,
    serversTable,
    usersTable,
} from '../src/postgres/schema.ts';
import { listAgentTurns } from '../src/server-agents/list-agent-turns.ts';
import {
    readAgentRunTrigger,
    readAgentRunTriggers,
} from '../src/server-agents/read-agent-run-trigger.ts';
import { recordAgentTurnSummary } from '../src/server-agents/record-agent-turn.ts';
import type { HausUser } from '../src/users/haus-user.ts';
import { testAgentHome } from './agent-home.ts';
import { deliverHumanMessage } from './human-message.fixture.ts';
import { startMigratedDatabase, type TestDatabase } from './postgres-cluster.ts';
import { RecordingRunner } from './recording-runner.ts';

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

class FakeTransport implements DeliveryTransport {
    readonly online = new Set<string>();
    readonly sent: AgentCommand[] = [];

    isOnline(computerId: string) {
        return this.online.has(computerId);
    }

    send(computerId: string, frame: AgentCommand) {
        if (!this.online.has(computerId)) {
            return false;
        }
        this.sent.push(frame);
        return true;
    }
}

test('a failed turn still names and quotes the human message that woke it', async () => {
    const seed = await seedAgent();
    await insertMessage(seed, 'msg_triggerhuman01', 'set up **tinylink**');
    const transport = new FakeTransport();
    const runner = new RecordingRunner();
    transport.online.add(seed.computerId);
    runner.attach(seed.agentId);
    const delivery = new AgentDelivery(connection.db, transport, undefined, runner);

    await deliverHumanMessage(connection.db, delivery, {
        agentId: seed.agentId,
        chatId: seed.chatId,
        content: 'set up tinylink',
        dedupeKey: 'msg_triggerhuman01',
        serverId: seed.serverId,
    });
    const [runId = ''] = runner.starts().map((frame) => frame.runId);
    await delivery.onAck({ agentId: seed.agentId, runId });
    await delivery.onTurnSettled(seed.computerId, summary(seed.agentId, runId, 'failed'));

    const [turn] = await listAgentTurns(connection.db, seed.owner, {
        agentId: seed.agentId,
        limit: 10,
        serverId: seed.serverId,
    });
    expect(turn).toMatchObject({
        runId,
        status: 'failed',
        totalTokens: null,
        trigger: {
            author: 'human',
            chatId: seed.chatId,
            kind: 'message',
            messageId: 'msg_triggerhuman01',
            preview: { attachmentCount: 0, content: 'set up **tinylink**' },
        },
    });

    const reader = await addMember(seed.serverId);
    const read = async () => {
        const [row] = await listAgentTurns(connection.db, reader, {
            agentId: seed.agentId,
            limit: 10,
            serverId: seed.serverId,
        });
        return row?.trigger;
    };
    expect(await read()).toEqual(turn?.trigger ?? null);
    await deleteChannel(seed);
    expect(await read()).toEqual({ kind: 'private' });
});

test('a running turn names its trigger before it settles, gated like agent.turns', async () => {
    const seed = await seedAgent();
    const transport = new FakeTransport();
    const runner = new RecordingRunner();
    transport.online.add(seed.computerId);
    runner.attach(seed.agentId);
    const delivery = new AgentDelivery(connection.db, transport, undefined, runner);

    await deliverHumanMessage(connection.db, delivery, {
        agentId: seed.agentId,
        chatId: seed.chatId,
        content: 'draft the launch post',
        dedupeKey: 'msg_triggerrunning01',
        serverId: seed.serverId,
    });
    const [runId = ''] = runner.starts().map((frame) => frame.runId);
    await delivery.onAck({ agentId: seed.agentId, runId });

    const input = { agentId: seed.agentId, runId, serverId: seed.serverId };
    expect(await listAgentTurns(connection.db, seed.owner, { ...input, limit: 1 })).toEqual([]);
    await connection.db
        .delete(chatMessagesTable)
        .where(eq(chatMessagesTable.id, 'msg_triggerrunning01'));
    expect(await readAgentRunTrigger(connection.db, seed.owner, input)).toEqual({
        trigger: {
            author: 'human',
            chatId: seed.chatId,
            kind: 'message',
            messageId: 'msg_triggerrunning01',
            preview: null,
        },
    });
    expect(
        await readAgentRunTriggers(connection.db, seed.owner, {
            agentId: seed.agentId,
            runIds: [runId, runId, 'run_unknown02'],
            serverId: seed.serverId,
        })
    ).toEqual([
        {
            runId,
            trigger: {
                author: 'human',
                chatId: seed.chatId,
                kind: 'message',
                messageId: 'msg_triggerrunning01',
                preview: null,
            },
        },
        { runId: 'run_unknown02', trigger: null },
    ]);

    expect(
        await readAgentRunTrigger(connection.db, seed.owner, { ...input, runId: 'run_unknown01' })
    ).toEqual({ trigger: null });

    const reader = await addMember(seed.serverId);
    expect(await readAgentRunTrigger(connection.db, reader, input)).toMatchObject({
        trigger: { chatId: seed.chatId, kind: 'message' },
    });
    await deleteChannel(seed);
    expect(await readAgentRunTrigger(connection.db, reader, input)).toEqual({
        trigger: { kind: 'private' },
    });
    expect(
        await readAgentRunTriggers(connection.db, reader, {
            agentId: seed.agentId,
            runIds: [runId],
            serverId: seed.serverId,
        })
    ).toEqual([{ runId, trigger: { kind: 'private' } }]);
});

test('a turn the Server never dispatched reports no trigger instead of guessing', async () => {
    const seed = await seedAgent();
    await recordAgentTurnSummary(connection.db, seed.computerId, {
        ...summary(seed.agentId, 'run_triggerlegacy01', 'completed'),
        tokenUsage: {
            inputTokens: 14,
            outputTokens: 7,
            cacheReadTokens: 0,
            cacheWriteTokens: 0,
            totalTokens: 21,
        },
    });

    const turns = await listAgentTurns(connection.db, seed.owner, {
        agentId: seed.agentId,
        limit: 10,
        serverId: seed.serverId,
    });
    expect(turns.map((turn) => turn.trigger)).toEqual([null]);
    expect(turns[0]?.totalTokens).toBe(21);
});

async function deleteChannel(seed: Awaited<ReturnType<typeof seedAgent>>) {
    await connection.db
        .update(chatsTable)
        .set({ deletedAt: new Date(), deletedByUserId: seed.owner.id })
        .where(eq(chatsTable.id, seed.chatId));
}

async function insertMessage(
    seed: Awaited<ReturnType<typeof seedAgent>>,
    id: string,
    content: string
) {
    await connection.db.insert(chatMessagesTable).values({
        authorUserId: seed.owner.id,
        chatId: seed.chatId,
        content,
        id,
        nonce: id,
        sequence: 1,
        serverId: seed.serverId,
    });
}

function summary(agentId: string, runId: string, status: 'completed' | 'failed') {
    return {
        activity: { operations: [] },
        agentId,
        endedAt: new Date().toISOString(),
        messageCount: 0,
        modelId: 'fake-model',
        outputProduced: false,
        runId,
        runtimeId: 'fake',
        startedAt: new Date().toISOString(),
        status,
        summary: status,
        tokenUsage: null,
        type: 'turn',
        visibleMessages: [],
    } satisfies AgentTurnSummary;
}

async function seedAgent() {
    const db = connection.db;
    const userId = createOpaqueId('usr');
    const serverId = createOpaqueId('srv');
    const computerId = createOpaqueId('cmp');
    const agentId = createOpaqueId('agt');
    const chatId = createOpaqueId('cht');
    await db.insert(usersTable).values({ authSubject: createOpaqueId('clk'), id: userId });
    await db
        .insert(serversTable)
        .values({ displayName: 'Triggers', id: serverId, slug: createOpaqueId('slug') });
    await db.insert(serverMembershipsTable).values({
        handle: `human-${randomBytes(4).toString('hex')}`,
        id: createOpaqueId('mem'),
        role: 'owner',
        serverId,
        userId,
    });
    await db.insert(computersTable).values({
        attachedByUserId: userId,
        credentialHash: randomBytes(32).toString('hex'),
        id: computerId,
        serverId,
    });
    await db.insert(agentsTable).values({
        computerId,
        desiredModelId: 'fake-model',
        desiredRuntimeId: 'fake',
        displayName: 'Ada',
        handle: `ada-${randomBytes(4).toString('hex')}`,
        homeTimezone: 'UTC',
        id: agentId,
        homeProjectId: await testAgentHome(db, serverId),
        serverId,
    });
    await db.insert(chatsTable).values({
        id: chatId,
        kind: 'channel',
        name: `room-${randomBytes(4).toString('hex')}`,
        serverId,
    });
    await db.insert(channelMembersTable).values({ chatId, serverId, userId });
    return { agentId, chatId, computerId, owner: { id: userId } as HausUser, serverId };
}

async function addMember(serverId: string) {
    const userId = createOpaqueId('usr');
    await connection.db
        .insert(usersTable)
        .values({ authSubject: createOpaqueId('clk'), id: userId });
    await connection.db.insert(serverMembershipsTable).values({
        handle: `human-${randomBytes(4).toString('hex')}`,
        id: createOpaqueId('mem'),
        role: 'member',
        serverId,
        userId,
    });
    return { id: userId } as HausUser;
}
