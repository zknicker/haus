import type { AgentActivityEvent, AgentCommand } from '@haus/api';
import { machineChangeHolds } from '../agent-machine/machine-change-read.ts';
import { revokeRunnerCredentialsForRun } from '../computers/runner-credentials.ts';
import { enqueueIdlePickup } from '../issues/idle-issue-pickup.ts';
import { planAfterYield, yieldMemoryTidy } from '../memory-tidy/memory-tidy-yield.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import type { PreparedRealtimeEvent } from '../realtime/topic.ts';
import { appendServerAgentActivity } from '../server-agents/agent-activity.ts';
import { abandonsResentRun } from './abandoned-run.ts';
import { planBusyNotice } from './busy-notice.ts';
import { markCursorSubsumedSeen } from './cursors.ts';
import {
    type DeferredConfiguration,
    isConfigured,
    rotateDeferredConfiguration,
    type ConfiguredAgent,
} from './deferred-configuration.ts';
import { readAgentDispatchConfig } from './dispatch-config.ts';
import { startFrame } from './drain-selection.ts';
import { AgentLoopRoute, type LoopFrame } from './loop-host.ts';
import { planNewRun } from './new-run-plan.ts';
import { isBackedOff } from './retry-policy.ts';
import { endRunRecord, prepareLastTextEvents } from './run-end.ts';
import * as store from './store.ts';
import { withholdContinuation } from './withheld-continuation.ts';

export interface DeliveryTransport {
    isOnline(computerId: string): boolean;
    send(computerId: string, frame: AgentCommand): boolean;
}

export interface DispatchPlan {
    activities?: AgentActivityEvent[];
    startEvents?: PreparedRealtimeEvent[];
    computerId: string;
    configuration?: DeferredConfiguration;
    frame: LoopFrame;
    placementGeneration?: number;
    serverId: string;
    stoppedRun?: { agentId: string; runId: string };
    suppressSend?: boolean;
}

export interface DispatchOptions {
    idlePickup?: boolean;
    resendActive?: boolean;
}

export async function planDispatch(
    tx: HausDatabase,
    route: AgentLoopRoute,
    transport: DeliveryTransport,
    agentId: string,
    options?: DispatchOptions
) {
    const plan = await planDispatchFrame(tx, route, transport, agentId, options);
    return plan ? await route.bindRunCredential(tx, plan) : null;
}

type PlanDispatchFrame = (
    tx: HausDatabase,
    route: AgentLoopRoute,
    transport: DeliveryTransport,
    agentId: string,
    options?: DispatchOptions
) => Promise<DispatchPlan | null>;

const planDispatchFrame: PlanDispatchFrame = async (tx, route, transport, agentId, options) => {
    const state = await store.readDeliveryState(tx, agentId);
    const config = await readAgentDispatchConfig(tx, agentId);
    if (!(state && isConfigured(config)) || state.stopped) {
        return null;
    }
    if (!(await route.canStart(tx, agentId))) {
        return null;
    }
    if (route.isDraining() && !(state.activeRunId && state.acceptedAt)) {
        return null;
    }
    await markCursorSubsumedSeen(tx, { agentId, serverId: state.serverId });
    const held = await withholdContinuation(tx, state, route.heldSources());
    if (held) {
        return planAfterYield(held, await planDispatchFrame(tx, route, transport, agentId));
    }
    if (state.activeRunId && state.activeRunComputerId) {
        return await planActiveRun(
            tx,
            route,
            transport,
            {
                agentId,
                computerId: state.activeRunComputerId,
                config,
                runId: state.activeRunId,
                state,
            },
            options
        );
    }
    if (await holdsNewRun(tx, transport, state)) {
        return null;
    }
    if (options?.idlePickup) {
        await enqueueIdlePickup(tx, agentId);
    }
    return await planNewRun(tx, state, config, route.heldSources());
};

async function planActiveRun(
    tx: HausDatabase,
    route: AgentLoopRoute,
    transport: DeliveryTransport,
    active: {
        agentId: string;
        computerId: string;
        config: ConfiguredAgent;
        runId: string;
        state: store.AgentDeliveryRow;
    },
    options?: DispatchOptions
) {
    const { agentId, computerId, config, runId, state } = active;
    if (!state.acceptedAt || options?.resendActive) {
        await store.markDispatched(tx, { agentId, runId });
        const frame = await startFrame(tx, state, config);
        if (await abandonsResentRun(tx, { agentId, frame, serverId: state.serverId })) {
            const activity = await appendServerAgentActivity(tx, {
                agentId,
                category: 'working',
                phase: 'failed',
                runId,
                serverId: state.serverId,
            });
            const configuration = await rotateDeferredConfiguration(tx, {
                activeRunModelId: state.activeRunModelId,
                activeRunReasoningEffort: state.activeRunReasoningEffort,
                activeRunRuntimeId: state.activeRunRuntimeId,
                agentId,
                serverId: state.serverId,
            });
            await revokeRunnerCredentialsForRun(tx, {
                agentId,
                runId,
                serverId: state.serverId,
            });
            const lastText = await endRunRecord(tx, { agentId, serverId: state.serverId });
            const lastTextEvents = await prepareLastTextEvents(tx, lastText);
            const next = await planDispatchFrame(tx, route, transport, agentId);
            if (next) {
                return {
                    ...next,
                    activities: [...(activity ? [activity] : []), ...(next.activities ?? [])],
                    configuration: configuration ?? next.configuration,
                    startEvents: [...lastTextEvents, ...(next.startEvents ?? [])],
                } satisfies DispatchPlan | null;
            }
            return {
                activities: activity ? [activity] : [],
                computerId,
                configuration: configuration ?? undefined,
                frame,
                serverId: state.serverId,
                startEvents: lastTextEvents,
                suppressSend: true,
            } satisfies DispatchPlan | null;
        }
        return {
            computerId,
            frame,
            serverId: state.serverId,
        } satisfies DispatchPlan | null;
    }
    const yielded = await yieldMemoryTidy(tx, state, route.heldSources());
    if (yielded) {
        return planAfterYield(yielded, await planDispatchFrame(tx, route, transport, agentId));
    }
    const notice = await planBusyNotice(tx, {
        agentId,
        runId,
        serverId: state.serverId,
    });
    return notice
        ? {
              computerId,
              frame: notice,
              serverId: state.serverId,
          }
        : null;
}

async function holdsNewRun(
    tx: HausDatabase,
    transport: DeliveryTransport,
    state: store.AgentDeliveryRow
) {
    const isOnline = (computerId: string) => transport.isOnline(computerId);
    return isBackedOff(state) || (await machineChangeHolds(tx, { ...state, isOnline }));
}
