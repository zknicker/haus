import { afterAll, beforeAll } from 'bun:test';
import { randomBytes } from 'node:crypto';
import type { AgentCommand, AgentTurnSummary } from '@haus/api';
import { and, eq, ne } from 'drizzle-orm';
import { AgentDelivery, type DeliveryTransport } from '../src/agent-delivery/delivery.ts';
import { createCaptainChat } from '../src/chats/captain-chat.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import {
    agentInboxExactVisibilityTable,
    agentInboxTable,
    agentSessionRotationsTable,
    agentsTable,
    agentTurnsTable,
    chatMessagesTable,
    chatsTable,
    computersTable,
    serverMembershipsTable,
    serversTable,
    usersTable,
} from '../src/postgres/schema.ts';
import { testAgentHome } from './agent-home.ts';
import { startMigratedDatabase, type TestDatabase } from './postgres-cluster.ts';
import { RecordingRunner } from './recording-runner.ts';

interface SuiteState {
    cluster: TestDatabase;
    connection: HausConnection;
}

export const suiteState: SuiteState = {} as SuiteState;

export class FakeTransport implements DeliveryTransport {
    readonly online = new Set<string>();
    readonly sent: { computerId: string; frame: AgentCommand }[] = [];

    isOnline(computerId: string) {
        return this.online.has(computerId);
    }

    send(computerId: string, frame: AgentCommand) {
        if (!this.online.has(computerId)) {
            return false;
        }
        this.sent.push({ computerId, frame });
        return true;
    }

    framesOfType<T extends AgentCommand['type']>(type: T) {
        return this.sent
            .map((entry) => entry.frame)
            .filter((frame): frame is Extract<AgentCommand, { type: T }> => frame.type === type);
    }
}

export interface Seed {
    agentHandle: string;
    agentId: string;
    chatId: string;
    computerId: string;
    serverId: string;
    userId: string;
}

export async function seedAgent(runtimeId = 'fake') {
    const db = suiteState.connection.db;
    const userId = createOpaqueId('usr');
    const serverId = createOpaqueId('srv');
    const computerId = createOpaqueId('cmp');
    const agentId = createOpaqueId('agt');
    const agentHandle = `ada-${randomBytes(4).toString('hex')}`;
    await db.insert(usersTable).values({ authSubject: createOpaqueId('clk'), id: userId });
    await db
        .insert(serversTable)
        .values({ displayName: 'Delivery', id: serverId, slug: createOpaqueId('slug') });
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
        desiredRuntimeId: runtimeId,
        displayName: 'Ada',
        handle: agentHandle,
        homeTimezone: 'UTC',
        id: agentId,
        homeProjectId: await testAgentHome(db, serverId),
        serverId,
    });
    const chatId = await createCaptainChat(db, { agentId, ownerUserId: null, serverId });
    return { agentHandle, agentId, chatId, computerId, serverId, userId } satisfies Seed;
}

export function attachedDelivery(seed: Seed) {
    const transport = new FakeTransport();
    const runner = new RecordingRunner();
    transport.online.add(seed.computerId);
    runner.attach(seed.agentId);
    const delivery = new AgentDelivery(suiteState.connection.db, transport, undefined, runner);
    return { delivery, runner, transport };
}

export function turnSummary(
    agentId: string,
    runId: string,
    status: 'completed' | 'failed',
    outputProduced: boolean = status === 'completed',
    failureKind?: AgentTurnSummary['failureKind']
) {
    return {
        activity: { operations: [] },
        agentId,
        endedAt: new Date().toISOString(),
        ...(failureKind ? { failureKind } : {}),
        messageCount: outputProduced ? 1 : 0,
        modelId: 'gpt-test',
        outputProduced,
        runId,
        runtimeId: 'codex',
        startedAt: new Date().toISOString(),
        status,
        summary: 'ok',
        tokenUsage: null,
        type: 'turn',
        visibleMessages: [],
    } satisfies AgentTurnSummary;
}

export async function countTurns(agentId: string) {
    const rows = await suiteState.connection.db
        .select({ id: agentTurnsTable.id })
        .from(agentTurnsTable)
        .where(eq(agentTurnsTable.agentId, agentId));
    return rows.length;
}

export async function countUnsettledPending(agentId: string) {
    const rows = await suiteState.connection.db
        .select({ id: agentInboxTable.id })
        .from(agentInboxTable)
        .where(and(eq(agentInboxTable.agentId, agentId), ne(agentInboxTable.state, 'seen')));
    return rows.length;
}

export async function readDeliveryLedger(agentId: string) {
    return await suiteState.connection.db
        .select({
            acceptedAt: agentInboxTable.acceptedAt,
            dedupeKey: agentInboxTable.dedupeKey,
            seenAt: agentInboxTable.seenAt,
            servedAt: agentInboxTable.servedAt,
            settledRunId: agentInboxTable.settledRunId,
            state: agentInboxTable.state,
        })
        .from(agentInboxTable)
        .where(eq(agentInboxTable.agentId, agentId));
}

export async function readRotations(agentId: string) {
    return await suiteState.connection.db
        .select({
            generation: agentSessionRotationsTable.generation,
            reason: agentSessionRotationsTable.reason,
        })
        .from(agentSessionRotationsTable)
        .where(eq(agentSessionRotationsTable.agentId, agentId))
        .orderBy(agentSessionRotationsTable.generation);
}

export async function readChatMessageContents(chatId: string) {
    return await suiteState.connection.db
        .select({ content: chatMessagesTable.content })
        .from(chatMessagesTable)
        .where(eq(chatMessagesTable.chatId, chatId));
}

export async function readExactVisibility(agentId: string) {
    return await suiteState.connection.db
        .select({
            messageId: agentInboxExactVisibilityTable.messageId,
            seenAt: agentInboxExactVisibilityTable.seenAt,
            servedRunId: agentInboxExactVisibilityTable.servedRunId,
        })
        .from(agentInboxExactVisibilityTable)
        .where(eq(agentInboxExactVisibilityTable.agentId, agentId));
}

export async function insertHumanMessage(seed: Seed, content: string, sequence: number) {
    const messageId = createOpaqueId('msg');
    await suiteState.connection.db.insert(chatMessagesTable).values({
        authorUserId: seed.userId,
        chatId: seed.chatId,
        content,
        id: messageId,
        nonce: createOpaqueId('nonce'),
        sequence,
        serverId: seed.serverId,
    });
    return messageId;
}

export async function addDmChat(seed: Seed) {
    const db = suiteState.connection.db;
    const userId = createOpaqueId('usr');
    const chatId = createOpaqueId('cht');
    await db.insert(usersTable).values({ authSubject: createOpaqueId('clk'), id: userId });
    await db.insert(serverMembershipsTable).values({
        handle: `human-${randomBytes(4).toString('hex')}`,
        id: createOpaqueId('mem'),
        role: 'member',
        serverId: seed.serverId,
        userId,
    });
    await db.insert(chatsTable).values({
        id: chatId,
        kind: 'channel',
        name: `room-${randomBytes(4).toString('hex')}`,
        serverId: seed.serverId,
    });
    return chatId;
}

export function registerSuiteLifecycle() {
    beforeAll(async () => {
        suiteState.cluster = await startMigratedDatabase();
        suiteState.connection = await connectHausDatabase(suiteState.cluster.databaseUrl);
    });

    afterAll(async () => {
        await suiteState.connection?.close();
        await suiteState.cluster?.stop();
    });
}
