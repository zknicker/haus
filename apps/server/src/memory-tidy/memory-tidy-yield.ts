import { and, ne } from 'drizzle-orm';
import { endActiveRun } from '../agent-delivery/interrupt-active-run.ts';
import * as store from '../agent-delivery/store.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentInboxTable } from '../postgres/schema.ts';
import { memoryTidySource } from './memory-tidy-queue.ts';

export async function yieldMemoryTidy(
    tx: HausDatabase,
    state: store.AgentDeliveryRow & { activeRunComputerId: string; activeRunId: string }
) {
    const runRows = await store.listInboxItemsForRun(tx, {
        agentId: state.agentId,
        runId: state.activeRunId,
    });
    if (!runRows.some((row) => row.source === memoryTidySource)) {
        return null;
    }
    const [waiting] = await tx
        .select({ id: agentInboxTable.id })
        .from(agentInboxTable)
        .where(and(store.queuedFor(state.agentId), ne(agentInboxTable.source, memoryTidySource)))
        .limit(1);
    if (!waiting) {
        return null;
    }
    return await endActiveRun(
        tx,
        { agentId: state.agentId, serverId: state.serverId },
        state,
        'interrupted'
    );
}
