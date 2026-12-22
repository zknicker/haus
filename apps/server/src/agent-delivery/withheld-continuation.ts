import type { YieldedRun } from '../memory-tidy/memory-tidy-yield.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { endActiveRun } from './interrupt-active-run.ts';
import * as store from './store.ts';

export async function withholdContinuation(
    tx: HausDatabase,
    state: store.AgentDeliveryRow,
    heldSources: readonly string[]
) {
    const { activeRunComputerId, activeRunId, agentId, serverId } = state;
    if (!(heldSources.length > 0 && activeRunId && activeRunComputerId)) {
        return null;
    }
    const rows = await store.listInboxItemsForRun(tx, { agentId, runId: activeRunId });
    if (!rows.some((row) => heldSources.includes(row.source))) {
        return null;
    }
    const ended = await endActiveRun(
        tx,
        { agentId, serverId },
        { ...state, activeRunComputerId, activeRunId },
        'interrupted'
    );
    return { ...ended, agentId, serverId } satisfies YieldedRun | null;
}
