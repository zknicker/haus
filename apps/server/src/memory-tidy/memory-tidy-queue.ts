import {
    type AgentTurnSummary,
    type MemoryTidyAttention,
    type MemoryTidyCause,
    memoryTidyAttentionSchema,
    memoryTidyIntervalMs,
} from '@haus/api';
import { and, eq, gt, isNull, ne, or } from 'drizzle-orm';
import type { AgentDelivery } from '../agent-delivery/delivery.ts';
import { inboxWork } from '../agent-delivery/inbox-work.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { createOpaqueId } from '../postgres/opaque-id.ts';
import { agentInboxTable, agentsTable } from '../postgres/schema.ts';
import { lockServerRow } from '../servers/server-lock.ts';

export const memoryTidySource = 'memory_tidy';

export async function queueMemoryTidy(
    tx: HausDatabase,
    input: { agentId: string; cause: MemoryTidyCause; now?: Date; serverId: string }
) {
    const now = input.now ?? new Date();
    if (!(await isCaptain(tx, input)) || (await tidiedSince(tx, input.agentId, now))) {
        return false;
    }
    const attention: MemoryTidyAttention = {
        cause: input.cause,
        createdAt: now.toISOString(),
        id: `memory-tidy:${input.agentId}:${createOpaqueId('tidy')}`,
    };
    await inboxWork.enqueue(tx, {
        agentId: input.agentId,
        chatId: null,
        content: JSON.stringify(attention),
        createdAt: now,
        dedupeKey: attention.id,
        serverId: input.serverId,
        source: memoryTidySource,
    });
    return true;
}

export async function requestMemoryTidy(
    db: HausDatabase,
    delivery: Pick<AgentDelivery, 'dispatchAgent'>,
    input: { agentId: string; cause: MemoryTidyCause; serverId: string }
) {
    const queued = await db.transaction(async (tx) => {
        await lockServerRow(tx, input.serverId);
        return await queueMemoryTidy(tx, input);
    });
    if (queued) {
        await delivery.dispatchAgent(input.agentId, input.serverId);
    }
    return queued;
}

export function memoryTidyCauseOf(
    summary: Pick<AgentTurnSummary, 'compacted' | 'memoryCrossedWarning'>
) {
    if (summary.compacted) {
        return 'compaction' satisfies MemoryTidyCause;
    }
    return summary.memoryCrossedWarning ? ('memory-warning' satisfies MemoryTidyCause) : null;
}

export function decodeMemoryTidy(content: string) {
    return memoryTidyAttentionSchema.parse(JSON.parse(content));
}

async function isCaptain(tx: HausDatabase, input: { agentId: string; serverId: string }) {
    const [agent] = await tx
        .select({ kind: agentsTable.kind })
        .from(agentsTable)
        .where(
            and(
                eq(agentsTable.serverId, input.serverId),
                eq(agentsTable.id, input.agentId),
                isNull(agentsTable.retiredAt)
            )
        )
        .limit(1);
    return agent?.kind === 'captain';
}

async function tidiedSince(tx: HausDatabase, agentId: string, now: Date) {
    const [recent] = await tx
        .select({ id: agentInboxTable.id })
        .from(agentInboxTable)
        .where(
            and(
                eq(agentInboxTable.agentId, agentId),
                eq(agentInboxTable.source, memoryTidySource),
                or(
                    ne(agentInboxTable.state, 'seen'),
                    gt(agentInboxTable.createdAt, new Date(now.getTime() - memoryTidyIntervalMs))
                )
            )
        )
        .limit(1);
    return recent !== undefined;
}
