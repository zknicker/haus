import { settleAgentBackgroundClaims } from '../claims/background-claims.ts';
import { revokeRunnerCredentialsForRun } from '../computers/runner-credentials.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { appendServerAgentActivity } from '../server-agents/agent-activity.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { rotateDeferredConfiguration } from './deferred-configuration.ts';
import * as store from './store.ts';
import { retireQueuedSubagentWakes } from './subagent-wake-request.ts';

/**
 * Clears an Agent's active run for a stop or a reset: revokes its credential,
 * requeues its inbox items, records the interruption, and settles its background
 * claims. A human Stop (`stop: true`) also sets the flag and retires queued
 * sub-agent wakes. Returns what the caller must announce, or null when no run is
 * active.
 */
export async function interruptActiveRun(
    db: HausDatabase,
    input: { agentId: string; serverId: string },
    options: { stop?: boolean } = {}
) {
    return await db.transaction(async (tx) => {
        await lockServerRow(tx, input.serverId);
        const state = await store.readDeliveryState(tx, input.agentId);
        if (options.stop) {
            await store.setStopped(tx, { ...input, stopped: true });
            await retireQueuedSubagentWakes(tx, input.agentId);
        }
        if (!(state?.activeRunId && state.activeRunComputerId)) {
            return null;
        }
        return await endActiveRun(tx, input, {
            ...state,
            activeRunComputerId: state.activeRunComputerId,
            activeRunId: state.activeRunId,
        });
    });
}

/**
 * {@link interruptActiveRun}'s work on a run the caller already read under the Server
 * lock: the active run ends `phase` (failed for a kill, interrupted for a yield).
 */
export async function endActiveRun(
    tx: HausDatabase,
    input: { agentId: string; serverId: string },
    state: store.AgentDeliveryRow & { activeRunComputerId: string; activeRunId: string },
    phase: 'failed' | 'interrupted' = 'failed'
) {
    await revokeRunnerCredentialsForRun(tx, {
        agentId: input.agentId,
        runId: state.activeRunId,
        serverId: input.serverId,
    });
    await store.requeueInboxItemsForRun(tx, {
        agentId: input.agentId,
        runId: state.activeRunId,
    });
    const activity = await appendServerAgentActivity(tx, {
        agentId: input.agentId,
        category: 'working',
        phase,
        runId: state.activeRunId,
        serverId: input.serverId,
    });
    const configuration = await rotateDeferredConfiguration(tx, {
        activeRunModelId: state.activeRunModelId,
        activeRunReasoningEffort: state.activeRunReasoningEffort,
        activeRunRuntimeId: state.activeRunRuntimeId,
        agentId: input.agentId,
        serverId: input.serverId,
    });
    const claimEvents = await settleAgentBackgroundClaims(tx, killedRun(input, state));
    await store.clearActiveRun(tx, input.agentId);
    return {
        activity,
        chatId: state.activeRunChatId,
        computerId: state.activeRunComputerId,
        configuration,
        runId: state.activeRunId,
        claimEvents,
    };
}

/**
 * A stopped run leaves its open claims visible for recovery.
 */
export function killedRun(
    input: { agentId: string; serverId: string },
    state: { activeRunId: string | null }
) {
    return {
        agentId: input.agentId,
        runId: state.activeRunId ?? '',
        serverId: input.serverId,
    };
}
