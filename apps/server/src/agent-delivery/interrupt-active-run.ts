import { settleAgentBackgroundClaims } from '../claims/background-claims.ts';
import { revokeRunnerCredentialsForRun } from '../computers/runner-credentials.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { appendServerAgentActivity } from '../server-agents/agent-activity.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { rotateDeferredConfiguration } from './deferred-configuration.ts';
import { countLastText, endRunRecord, prepareLastTextEvents } from './run-end.ts';
import * as store from './store.ts';
import { retireQueuedSubagentWakes } from './subagent-wake-request.ts';
import { retireTurnContinuation } from './turn-cut.ts';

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
        const ended =
            state?.activeRunId && state.activeRunComputerId
                ? await endActiveRun(tx, input, {
                      ...state,
                      activeRunComputerId: state.activeRunComputerId,
                      activeRunId: state.activeRunId,
                  })
                : null;
        if (options.stop) {
            await retireTurnContinuation(tx, input.agentId);
        }
        const leftText = ended ? null : await countLastText(tx, input);
        return { ended, leftTextEvents: await prepareLastTextEvents(tx, leftText) };
    });
}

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
    const run = killedRun(input, state);
    const claimEvents = await settleAgentBackgroundClaims(tx, run);
    const lastText = await endRunRecord(tx, run);
    return {
        activity,
        chatId: state.activeRunChatId,
        computerId: state.activeRunComputerId,
        configuration,
        runId: state.activeRunId,
        runEvents: [...claimEvents, ...(await prepareLastTextEvents(tx, lastText))],
    };
}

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
