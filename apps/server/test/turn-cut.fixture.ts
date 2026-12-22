import type { AgentTurnSummary } from '@haus/api';
import { and, asc, eq } from 'drizzle-orm';
import { readDeliveryState } from '../src/agent-delivery/store.ts';
import type { HausDatabase } from '../src/postgres/connection.ts';
import {
    agentDeliveryTable,
    agentInboxTable,
    agentTurnsTable,
    chatMessagesTable,
} from '../src/postgres/schema.ts';
import { deliverHuman, offlineDelivery, type Seed, seedAgent } from './agent-inbox-harness.ts';
import { settledTurn } from './settled-turn.fixture.ts';

export async function runningTurn(db: HausDatabase) {
    const seed = await seedAgent(db);
    const { delivery, runner, transport } = offlineDelivery(db, seed);
    transport.online.add(seed.computerId);
    runner.attach(seed.agentId);
    const messageId = await deliverHuman(db, delivery, seed, {
        chatId: seed.captainChatId,
        content: 'Ship the settings page.',
    });
    const [message] = await db
        .select({
            chatId: chatMessagesTable.chatId,
            id: chatMessagesTable.id,
            sequence: chatMessagesTable.sequence,
        })
        .from(chatMessagesTable)
        .where(eq(chatMessagesTable.id, messageId));
    const read = { visibleMessages: message ? [message] : [] };
    const firstRunId = runner.starts()[0]?.runId ?? '';
    return {
        crashed: (runId = firstRunId) => ({ ...crashedTurn(seed, runId), ...read }),
        cutByUpdate: () => ({ ...cutTurn(seed, firstRunId), ...read }),
        delivery,
        messageId,
        runner,
        seed,
    };
}

export function cutTurn(seed: Seed, runId: string) {
    return {
        ...settledTurn(seed, runId),
        failureCode: 'runner-replaced',
        failureKind: 'update',
        outputProduced: true,
        status: 'interrupted',
    } satisfies AgentTurnSummary;
}

export function crashedTurn(seed: Seed, runId = '') {
    return {
        ...settledTurn(seed, runId),
        failureCode: 'runner-crashed',
        failureFingerprint: '0123456789abcdef',
        failureKind: 'restart',
        outputProduced: true,
        status: 'failed',
    } satisfies AgentTurnSummary;
}

export async function expireRetryAfter(db: HausDatabase, seed: Seed) {
    const state = await readDeliveryState(db, seed.agentId);
    if (!state?.pausedAt) {
        await db
            .update(agentDeliveryTable)
            .set({ retryAfter: new Date(Date.now() - 1000) })
            .where(eq(agentDeliveryTable.agentId, seed.agentId));
    }
}

export async function turns(db: HausDatabase, seed: Seed) {
    return await db
        .select({ failureKind: agentTurnsTable.failureKind, status: agentTurnsTable.status })
        .from(agentTurnsTable)
        .where(eq(agentTurnsTable.agentId, seed.agentId))
        .orderBy(asc(agentTurnsTable.reportedAt));
}

export async function continuations(db: HausDatabase, seed: Seed) {
    const rows = await db
        .select({ state: agentInboxTable.state })
        .from(agentInboxTable)
        .where(
            and(eq(agentInboxTable.agentId, seed.agentId), eq(agentInboxTable.source, 'turn_cut'))
        );
    return rows.map((row) => row.state);
}
