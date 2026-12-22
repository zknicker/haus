import type { AgentTurnSummary } from '@haus/api';
import type { HausDatabase } from '../postgres/connection.ts';
import { publishRealtime } from '../realtime/topic.ts';
import { recordReminderWakeUsage } from '../reminders/reminder-wake-usage.ts';
import { recordAgentTurnSummary } from '../server-agents/record-agent-turn.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { publishCommittedAgentActivity } from './activity-events.ts';
import {
    configureFrame,
    isConfigured,
    sendDeferredConfiguration,
} from './deferred-configuration.ts';
import { readAgentDispatchConfig } from './dispatch-config.ts';
import { emitDispatchPlan } from './dispatch-emit.ts';
import { type DeliveryTransport, planDispatch } from './dispatch-plan.ts';
import { publishAgentLifecycle } from './lifecycle.ts';
import { type AgentLoopHost, AgentLoopRoute } from './loop-host.ts';
import * as store from './store.ts';
import { judgeTurnCut } from './turn-cut.ts';
import { recoverSessionResume, settleRun } from './turn-settlement.ts';

interface HostedTurnSettlement {
    advanceMachineChange(agentId: string): Promise<void>;
    db: HausDatabase;
    dispatchAgent(agentId: string, serverId: string): Promise<void>;
    route: AgentLoopRoute;
    transport: DeliveryTransport;
}

export async function settleHostedTurn(
    deps: HostedTurnSettlement,
    host: AgentLoopHost,
    reported: AgentTurnSummary
) {
    const { db, route, transport } = deps;
    const summary = await judgeTurnCut(db, reported);
    const recordingComputerId =
        host.machineId ?? (await readAgentDispatchConfig(db, summary.agentId))?.computerId;
    if (recordingComputerId) {
        await recordAgentTurnSummary(db, recordingComputerId, summary);
    }
    const serverId = await store.readAgentServerId(db, summary.agentId);
    if (!serverId) {
        return;
    }
    await recordReminderWakeUsage(
        db,
        { agentId: summary.agentId, runId: summary.runId, serverId },
        summary.tokenUsage
    );
    if (summary.failureKind === 'session-resume' && !summary.outputProduced) {
        const recovery = await db.transaction(async (tx) => {
            const state = await lockSettlingRun(tx, route, host, serverId, summary);
            if (!state) {
                return null;
            }
            const recovered = await recoverSessionResume(tx, { serverId, state, summary });
            return {
                ...recovered,
                plan: await planDispatch(tx, route, transport, summary.agentId),
            };
        });
        if (!recovery) {
            return;
        }
        publishRealtime(recovery.claimEvents);
        if (recovery.activity) {
            publishCommittedAgentActivity(recovery.activity);
        }
        if (isConfigured(recovery.config)) {
            transport.send(
                recovery.config.computerId,
                configureFrame(summary.agentId, recovery.config)
            );
        }
        publishAgentLifecycle({
            agentId: summary.agentId,
            chatId: recovery.chatId,
            outcome: 'failed',
            phase: 'settled',
            runId: summary.runId,
            serverId,
        });
        emitDispatchPlan(route, transport, recovery.plan);
        await deps.advanceMachineChange(summary.agentId);
        return;
    }
    const settlement = await db.transaction(async (tx) => {
        const state = await lockSettlingRun(tx, route, host, serverId, summary);
        if (!state) {
            return null;
        }
        const settled = await settleRun(tx, { serverId, state, summary });
        return {
            ...settled,
            plan:
                summary.status === 'completed' || 'memoryTidyFailed' in settled
                    ? await planDispatch(tx, route, transport, summary.agentId)
                    : null,
        };
    });
    if (!settlement) {
        return;
    }
    publishRealtime(settlement.claimEvents);
    if (settlement.activity) {
        publishCommittedAgentActivity(settlement.activity);
    }
    if (settlement.configuration) {
        sendDeferredConfiguration(transport, summary.agentId, settlement.configuration);
    }
    publishAgentLifecycle({
        agentId: summary.agentId,
        chatId: settlement.chatId,
        outcome: summary.status,
        phase: 'settled',
        runId: summary.runId,
        serverId,
    });
    emitDispatchPlan(route, transport, settlement.plan);
    if (settlement.crewFinish) {
        await deps.dispatchAgent(settlement.crewFinish.agentId, settlement.crewFinish.serverId);
    }
    await deps.advanceMachineChange(summary.agentId);
}

async function lockSettlingRun(
    tx: HausDatabase,
    route: AgentLoopRoute,
    host: AgentLoopHost,
    serverId: string,
    summary: AgentTurnSummary
) {
    await lockServerRow(tx, serverId);
    const state = await store.readDeliveryState(tx, summary.agentId);
    return state?.activeRunId === summary.runId && route.hosts(state.activeRunComputerId, host)
        ? state
        : null;
}
