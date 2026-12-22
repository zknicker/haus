import { isBatchedChatlessInboxSource, isChatlessInboxSource } from '@haus/api';
import { invalidateFlush } from '../agent-machine/machine-change-store.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { createOpaqueId } from '../postgres/opaque-id.ts';
import { appendServerAgentActivity } from '../server-agents/agent-activity.ts';
import { recordRunTrigger } from '../server-agents/record-agent-turn.ts';
import { admitQueuedAgentDrain, restartIdleAgentChain } from './chain-budget.ts';
import { planChatlessRun } from './chatless-run.ts';
import type { ConfiguredAgent } from './deferred-configuration.ts';
import { startPromptFacts } from './dispatch-config.ts';
import type { DispatchPlan } from './dispatch-plan.ts';
import { chatIdsOf, claimRunItems, drainRowsFor, readDrainCandidates } from './drain-selection.ts';
import { buildInboxItems } from './inbox-items.ts';
import { isConcreteInboxSource as isConcreteSource } from './inbox-lanes.ts';
import { startRun } from './run-start.ts';
import * as store from './store.ts';
import { readUnreadElsewhere } from './unread-elsewhere.ts';

export async function planNewRun(
    tx: HausDatabase,
    state: store.AgentDeliveryRow,
    config: ConfiguredAgent,
    heldSources: readonly string[]
) {
    const { agentId } = state;
    const {
        candidates,
        lead: preferred,
        mayLead,
    } = await readDrainCandidates(tx, agentId, heldSources);
    if (!preferred) {
        return null;
    }
    const chainTurns = await restartIdleAgentChain(tx, agentId, state.agentChainTurns);
    const drain = { agentId, candidates, chainTurns, heldSources, lead: preferred };
    const admitted = await admitQueuedAgentDrain(tx, drain, drainRowsFor);
    if (!(admitted && mayLead(admitted.lead))) {
        return null;
    }
    await invalidateFlush(tx, { agentId, serverId: state.serverId });
    const first = admitted.lead;
    if (isChatlessInboxSource(first.source)) {
        const rows = isBatchedChatlessInboxSource(first.source) ? admitted.selected : [first];
        return await planChatlessRun(tx, { agentId, config, rows, state });
    }
    const runId = createOpaqueId('run');
    const concrete = isConcreteSource(first.source);
    const { drainRows, greets, noticeRows, selected, warmDrainRows } = await claimRunItems(tx, {
        agentId,
        concrete,
        runId,
        selected: admitted.selected,
    });
    const startEvents = await startRun(tx, {
        agentId,
        chatId: first.chatId,
        computerId: config.computerId,
        modelId: config.desiredModelId,
        reasoningEffort: config.desiredReasoningEffort,
        runId,
        runtimeId: config.desiredRuntimeId,
        serverId: state.serverId,
    });
    await recordRunTrigger(tx, { agentId, runId, serverId: state.serverId }, first);
    const activity = await appendServerAgentActivity(tx, {
        agentId,
        category: 'starting_work',
        phase: 'started',
        runId,
        serverId: state.serverId,
    });
    return {
        ...(activity ? { activities: [activity] } : {}),
        computerId: config.computerId,
        startEvents,
        frame: {
            agentId,
            ...startPromptFacts(config),
            agentName: config.agentName,
            chatId: first.chatId,
            drainItemIds: drainRows.map((row) => row.dedupeKey),
            ...(greets ? { greets: true as const } : {}),
            homeTimezone: config.homeTimezone,
            inbox: await buildInboxItems(tx, concrete ? selected : noticeRows, agentId),
            inboxDelivery: concrete ? 'concrete' : 'notice',
            modelId: config.desiredModelId,
            runId,
            runtimeId: config.desiredRuntimeId,
            sessionGeneration: config.sessionGeneration,
            totalPending: await store.countQueuedNoticeItems(tx, agentId),
            type: 'start',
            unreadElsewhere: await readUnreadElsewhere(tx, {
                agentId,
                drainedItemIds: [...drainRows, ...warmDrainRows].map((row) => row.id),
                representedChatIds: chatIdsOf(noticeRows),
                serverId: state.serverId,
            }),
            warmDrainItemIds: warmDrainRows.map((row) => row.dedupeKey),
        },
        serverId: state.serverId,
    } satisfies DispatchPlan | null;
}
