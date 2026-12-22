import { admitQueuedAgentDrain } from '../agent-delivery/chain-budget.ts';
import type { DispatchPlan } from '../agent-delivery/delivery.ts';
import { drainRowsFor, readDrainCandidates } from '../agent-delivery/drain-selection.ts';
import { endActiveRun } from '../agent-delivery/interrupt-active-run.ts';
import { publishAgentLifecycle } from '../agent-delivery/lifecycle.ts';
import type { AgentLoopRoute } from '../agent-delivery/loop-host.ts';
import * as store from '../agent-delivery/store.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { memoryTidySource } from './memory-tidy-queue.ts';

export type YieldedRun = Awaited<ReturnType<typeof endActiveRun>> & {
    agentId: string;
    serverId: string;
};

export async function yieldMemoryTidy(
    tx: HausDatabase,
    state: store.AgentDeliveryRow,
    heldSources: readonly string[]
) {
    const { activeRunComputerId, activeRunId, agentId } = state;
    if (!(activeRunId && activeRunComputerId)) {
        return null;
    }
    const runRows = await store.listInboxItemsForRun(tx, { agentId, runId: activeRunId });
    if (!runRows.some((row) => row.source === memoryTidySource)) {
        return null;
    }
    const drain = await readDrainCandidates(tx, agentId, heldSources);
    const candidates = drain.candidates.filter((row) => row.source !== memoryTidySource);
    const { lead, mayLead } = drain;
    if (!lead || lead.source === memoryTidySource) {
        return null;
    }
    const admitted = await admitQueuedAgentDrain(
        tx,
        { agentId, candidates, chainTurns: state.agentChainTurns, heldSources, lead },
        drainRowsFor
    );
    if (!admitted || admitted.lead.source === memoryTidySource || !mayLead(admitted.lead)) {
        return null;
    }
    const ended = await endActiveRun(
        tx,
        { agentId, serverId: state.serverId },
        { ...state, activeRunComputerId, activeRunId },
        'interrupted'
    );
    return { ...ended, agentId, serverId: state.serverId } satisfies YieldedRun | null;
}

export function planAfterYield(yielded: YieldedRun, next: DispatchPlan | null) {
    const stopped = {
        activities: yielded.activity ? [yielded.activity] : [],
        computerId: yielded.computerId,
        configuration: yielded.configuration ?? undefined,
        startEvents: yielded.claimEvents,
        stoppedRun: { agentId: yielded.agentId, runId: yielded.runId },
    };
    if (!next) {
        const stop = { agentId: yielded.agentId, runId: yielded.runId, type: 'stop' as const };
        const plan: DispatchPlan = {
            ...stopped,
            frame: stop,
            serverId: yielded.serverId,
            suppressSend: true,
        };
        return plan;
    }
    const plan: DispatchPlan = {
        ...next,
        activities: [...stopped.activities, ...(next.activities ?? [])],
        configuration: stopped.configuration ?? next.configuration,
        startEvents: [...stopped.startEvents, ...(next.startEvents ?? [])],
        stoppedRun: stopped.stoppedRun,
    };
    return plan;
}

export function stopYieldedTidy(route: AgentLoopRoute, plan: DispatchPlan) {
    if (!plan.stoppedRun) {
        return;
    }
    route.send(route.hostOf(plan.computerId), { ...plan.stoppedRun, type: 'stop' });
    publishAgentLifecycle({
        ...plan.stoppedRun,
        chatId: null,
        outcome: 'interrupted',
        phase: 'settled',
        serverId: plan.serverId,
    });
}
