import type { AddressedReason, AgentTurnSummary } from '@haus/api';
import { eq, max } from 'drizzle-orm';
import type { HausDatabase } from '../src/postgres/connection.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { agentsTable, chatMessagesTable, chatsTable } from '../src/postgres/schema.ts';
import { testAgentHome } from './agent-home.ts';
import { offlineDelivery, type Seed, seedAgent } from './agent-inbox-harness.ts';

async function nextSequence(db: HausDatabase, chatId: string) {
    const [head] = await db
        .select({ sequence: max(chatMessagesTable.sequence) })
        .from(chatMessagesTable)
        .where(eq(chatMessagesTable.chatId, chatId));
    return (head?.sequence ?? 0) + 1;
}

export async function post(
    db: HausDatabase,
    seed: Seed,
    delivery: ReturnType<typeof offlineDelivery>['delivery'],
    chatId: string,
    content = 'Can you check the deploy?',
    addressedReason: AddressedReason | null = null
) {
    const id = createOpaqueId('msg');
    const sequence = await nextSequence(db, chatId);
    await db.insert(chatMessagesTable).values({
        authorUserId: seed.userId,
        chatId,
        content,
        id,
        nonce: createOpaqueId('nonce'),
        sequence,
        serverId: seed.serverId,
    });
    await delivery.deliver({
        addressedReason,
        agentId: seed.agentId,
        chatId,
        content,
        dedupeKey: id,
        sequence,
        serverId: seed.serverId,
        source: 'human',
    });
    await db
        .update(chatsTable)
        .set({ lastMessageSequence: sequence })
        .where(eq(chatsTable.id, chatId));
    return { chatId, id, sequence };
}

export async function agentPost(
    db: HausDatabase,
    seed: Seed,
    chatId: string,
    agentId = seed.agentId,
    run: { completesReply?: boolean; runId: string } | null = null
) {
    const id = createOpaqueId('msg');
    const sequence = await nextSequence(db, chatId);
    await db.insert(chatMessagesTable).values({
        authorAgentId: agentId,
        chatId,
        completesReply: run?.completesReply ?? false,
        content: 'On it.',
        id,
        nonce: createOpaqueId('nonce'),
        runId: run?.runId ?? null,
        sequence,
        serverId: seed.serverId,
        sessionGeneration: 1,
    });
    return { chatId, id, sequence };
}

export async function wakeOn(
    db: HausDatabase,
    content = 'Can you check the deploy?',
    addressedReason: AddressedReason | null = null
) {
    const seed = await seedAgent(db);
    const { delivery, wake } = offlineDelivery(db, seed);
    const wakeMessage = await post(db, seed, delivery, seed.channelId, content, addressedReason);
    const start = await wake();
    const runId = start?.runId ?? '';
    await delivery.onAck({ agentId: seed.agentId, runId });
    const runner = {
        agentId: seed.agentId,
        capabilities: [],
        chatId: seed.channelId,
        computerId: seed.computerId,
        runId,
        runnerId: createOpaqueId('arc'),
        serverId: seed.serverId,
    };
    return { delivery, runner, seed, start, wakeMessage };
}

export function settledSummary(agentId: string, runId: string) {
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
        status: 'completed',
        summary: 'ok',
        tokenUsage: null,
        type: 'turn',
        visibleMessages: [],
    } satisfies AgentTurnSummary;
}

export async function addPeer(db: HausDatabase, seed: Seed) {
    const peerAgentId = createOpaqueId('agt');
    await db.insert(agentsTable).values({
        computerId: seed.computerId,
        desiredModelId: 'fake-model',
        desiredRuntimeId: 'fake',
        displayName: 'Cove',
        handle: `cove-${peerAgentId
            .slice(-6)
            .toLowerCase()
            .replace(/[^a-z0-9]/gu, 'x')}`,
        homeTimezone: 'UTC',
        id: peerAgentId,
        homeProjectId: await testAgentHome(db, seed.serverId),
        serverId: seed.serverId,
    });
    return peerAgentId;
}
