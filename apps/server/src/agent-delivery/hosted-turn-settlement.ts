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
import { endedBeforeCut, judgeTurnCut } from './turn-cut.ts';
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
    const serverId = await store.readAgentServerId(db, reported.agentId);
    if (!serverId) {
        return;
    }
    await recordReminderWakeUsage(
        db,
        { agentId: reported.agentId, runId: reported.runId, serverId },
        reported.tokenUsage
    );
    if (reported.failureKind === 'session-resume' && !reported.outputProduced) {
        const summary = reported;
        const recovery = await db.transaction(async (tx) => {
            const settling = await recordSettlingRun(tx, route, host, serverId, reported);
            if (!settling) {
                return null;
            }
            const recovered = await recoverSessionResume(tx, { serverId, ...settling });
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
        const settling = await recordSettlingRun(tx, route, host, serverId, reported);
        if (!settling) {
            return null;
        }
        const { summary } = settling;
        const settled = await settleRun(tx, { serverId, ...settling });
        return {
            ...settled,
            summary,
            plan:
                summary.status === 'completed' || 'memoryTidyFailed' in settled
                    ? await planDispatch(tx, route, transport, summary.agentId)
                    : null,
        };
    });
    if (!settlement) {
        return;
    }
    const { summary } = settlement;
    publishRealtime(settlement.claimEvents);
    publishRealtime(settlement.turnFailed);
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

async function recordSettlingRun(
    tx: HausDatabase,
    route: AgentLoopRoute,
    host: AgentLoopHost,
    serverId: string,
    reported: AgentTurnSummary
) {
    await lockServerRow(tx, serverId);
    const state = await store.readDeliveryState(tx, reported.agentId);
    const settles =
        state?.activeRunId === reported.runId && route.hosts(state.activeRunComputerId, host);
    const summary = settles ? await judgeTurnCut(tx, state, reported) : endedBeforeCut(reported);
    const computerId =
        host.machineId ?? (await readAgentDispatchConfig(tx, reported.agentId))?.computerId;
    if (computerId) {
        await recordAgentTurnSummary(tx, computerId, summary, { settles });
    }
    return settles ? { state, summary } : null;
}
