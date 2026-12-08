import {
    type Agent,
    type AgentActivityEvent,
    type AgentCommand,
    type AgentTurnSummary,
    isBatchedChatlessInboxSource,
    isChatlessInboxSource,
    type ReminderScriptCommand,
    type ReminderScriptResult,
} from '@haus/api';
import type { EffectRuntime } from '@haus/effect';
import type { MachineChangeStep } from '../agent-machine/advance-machine-change.ts';
import {
    advanceAgentMachine,
    advancePendingMachines,
    commitMachineSteps,
    type MachineChangeDeps,
} from '../agent-machine/machine-change-delivery.ts';
import { type MachineFences, unfencedMachines } from '../agent-machine/machine-change-effects.ts';
import { machineChangeHolds } from '../agent-machine/machine-change-read.ts';
import { invalidateFlush } from '../agent-machine/machine-change-store.ts';
import { retireOnServerComputers } from '../computers/agent-retirement.ts';
import { revokeRunnerCredentialsForRun } from '../computers/runner-credentials.ts';
import {
    planAfterYield,
    stopYieldedTidy,
    yieldMemoryTidy,
} from '../memory-tidy/memory-tidy-yield.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { createOpaqueId } from '../postgres/opaque-id.ts';
import type { PreparedRealtimeEvent } from '../realtime/topic.ts';
import { publishRealtime } from '../realtime/topic.ts';
import { settleReminderScript } from '../reminders/reminder-script-delivery.ts';
import { sendReminderScript } from '../reminders/reminder-script-placement.ts';
import { recordReminderWakeUsage } from '../reminders/reminder-wake-usage.ts';
import { readActiveAgentActivity } from '../server-agents/agent-activity-history.ts';
import { appendServerAgentActivity } from '../server-agents/agent-activity.ts';
import type { AgentConfigurationRotation } from '../server-agents/configure-agent.ts';
import { recordAgentTurnSummary, recordRunTrigger } from '../server-agents/record-agent-turn.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { abandonsResentRun } from './abandoned-run.ts';
import { listActiveRunAgents } from './active-runs.ts';
import { publishCommittedAgentActivity } from './activity-events.ts';
import { resetAgent } from './agent-reset.ts';
import { planBusyNotice } from './busy-notice.ts';
import { admitQueuedAgentDrain, restartIdleAgentChain } from './chain-budget.ts';
import { planChatlessRun } from './chatless-run.ts';
import { reconcileComputerAgents } from './computer-reconnect.ts';
import { applyConfiguration, sendAgentConfiguration } from './configuration-apply.ts';
import { markCursorSubsumedSeen } from './cursors.ts';
import {
    configureFrame,
    type DeferredConfiguration,
    isConfigured,
    rotateDeferredConfiguration,
    sendDeferredConfiguration,
} from './deferred-configuration.ts';
import {
    type AgentConfigureRequest,
    readAgentDispatchConfig,
    startPromptFacts,
} from './dispatch-config.ts';
import { dispatchEach } from './dispatch-each.ts';
import { traceAgentDispatch } from './dispatch-telemetry.ts';
import {
    chatIdsOf,
    claimRunItems,
    drainRowsFor,
    readDrainCandidates,
    startFrame,
} from './drain-selection.ts';
import type { EnqueueInput } from './enqueue-input.ts';
import * as failureHold from './failure-hold.ts';
import { buildInboxItems } from './inbox-items.ts';
import { isConcreteInboxSource as isConcreteSource } from './inbox-lanes.ts';
import { inboxWork } from './inbox-work.ts';
import { killActiveRun } from './kill-active-run.ts';
import { publishAgentLifecycle } from './lifecycle.ts';
import {
    type AgentLoopHost,
    AgentLoopRoute,
    type LoopFrame,
    offlineRunner,
    type RunnerWire,
    startOf,
} from './loop-host.ts';
import { consumeNoticeAck } from './notice-ack.ts';
import type { AgentResetRequest } from './reset-transaction.ts';
import { isBackedOff } from './retry-policy.ts';
import { startRun } from './run-start.ts';
import * as store from './store.ts';
import { recoverSessionResume, settleRun } from './turn-settlement.ts';
import { isolateUnrenderableItems } from './undeliverable-items.ts';
import { readUnreadElsewhere } from './unread-elsewhere.ts';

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
    /** A Captain's placement generation, set when its run's start is bound for the runner so its Machine pulls its `drive/` folder. A Task agent has no folder (ADR 0062). */
    placementGeneration?: number;
    serverId: string;
    stoppedRun?: { agentId: string; runId: string };
    suppressSend?: boolean;
}

interface DispatchOptions {
    resendActive?: boolean;
}

export class AgentDelivery {
    private readonly wakePauseLifts = new failureHold.WakePauseLifts();
    readonly route: AgentLoopRoute;

    constructor(
        private readonly db: HausDatabase,
        private readonly transport: DeliveryTransport,
        readonly runtime?: EffectRuntime<never>,
        runner: RunnerWire = offlineRunner,
        private readonly fences: MachineFences = unfencedMachines
    ) {
        this.route = new AgentLoopRoute(transport, runner);
    }

    /** Moves the Agent's pending Machine change a step (ADR 0057 decision 7). */
    async advanceMachineChange(agentId: string) {
        await advanceAgentMachine(this.machineDeps(), { agentId });
    }

    async commitMachineSteps(steps: readonly MachineChangeStep[]) {
        await commitMachineSteps(this.machineDeps(), steps);
    }

    async enqueue(tx: HausDatabase, input: EnqueueInput): Promise<void> {
        const source = input.source ?? 'human';
        await inboxWork.enqueue(tx, { ...input, source });
        if (source === 'human') {
            await failureHold.releaseHoldsForHuman(tx, input, this.wakePauseLifts);
        }
    }

    async deliver(input: EnqueueInput): Promise<void> {
        const plan = await traceAgentDispatch(this.runtime, input, async () =>
            this.db.transaction(async (tx) => {
                await lockServerRow(tx, input.serverId);
                await this.enqueue(tx, input);
                return this.planDispatch(tx, input.agentId);
            })
        );
        this.wakePauseLifts.announce(input.agentId);
        this.emit(plan);
    }

    async dispatchAgent(
        agentId: string,
        serverId: string,
        options?: DispatchOptions
    ): Promise<void> {
        try {
            await this.dispatchOnce(agentId, serverId, options);
        } catch (cause) {
            if (!(await isolateUnrenderableItems(this.db, { agentId, serverId }))) {
                throw cause;
            }
            await this.dispatchOnce(agentId, serverId, options);
        }
    }

    private async dispatchOnce(agentId: string, serverId: string, options?: DispatchOptions) {
        const plan = await traceAgentDispatch(this.runtime, { agentId, serverId }, async () =>
            this.db.transaction(async (tx) => {
                await lockServerRow(tx, serverId);
                await store.ensureDeliveryState(tx, { agentId, serverId });
                return this.planDispatch(tx, agentId, options);
            })
        );
        this.wakePauseLifts.announce(agentId);
        this.emit(plan);
    }

    async stop(input: { agentId: string; serverId: string }): Promise<void> {
        await this.killActiveRun(input, { stop: true });
        const config = await readAgentDispatchConfig(this.db, input.agentId);
        if (config?.computerId) {
            this.transport.send(config.computerId, {
                agentId: input.agentId,
                type: 'agent-stop-background',
            });
        }
        await this.advanceMachineChange(input.agentId);
    }

    /** A Task message sent with `interrupt` (ADR 0062): kill the live turn and run again. */
    async interrupt(input: { agentId: string; serverId: string }): Promise<void> {
        await this.killActiveRun(input);
        await this.dispatchAgent(input.agentId, input.serverId);
    }

    async start(input: { agentId: string; serverId: string }): Promise<void> {
        const plan = await this.db.transaction(async (tx) => {
            await lockServerRow(tx, input.serverId);
            await store.setStopped(tx, { ...input, stopped: false });
            await failureHold.clearDeliveryFailures(tx, input.agentId);
            await store.clearInboxNotices(tx, { agentId: input.agentId });
            return this.planDispatch(tx, input.agentId);
        });
        this.emit(plan);
    }

    async restart(input: { agentId: string; serverId: string }): Promise<void> {
        const config = await readAgentDispatchConfig(this.db, input.agentId);
        const host = config?.computerId ? this.route.hostOf(config.computerId) : null;
        if (!(host && this.route.isOnline(host))) {
            throw new Error('The runner must be online to restart this Agent.');
        }
        await this.killActiveRun(input);
        if (!this.route.send(host, { agentId: input.agentId, type: 'agent-restart' })) {
            throw new Error('The runner disconnected before the Agent could restart.');
        }
        await this.start(input);
    }

    async reset(input: AgentResetRequest) {
        await resetAgent({ db: this.db, route: this.route, transport: this.transport }, input);
    }

    async onAck(input: { agentId: string; runId: string }): Promise<void> {
        const stateAndPlan = await this.db.transaction(async (tx) => {
            const serverId = await store.readAgentServerId(tx, input.agentId);
            if (!serverId) {
                return null;
            }
            await lockServerRow(tx, serverId);
            await store.markAccepted(tx, input);
            const state = await store.readDeliveryState(tx, input.agentId);
            return {
                acceptedActivity:
                    state?.activeRunId === input.runId
                        ? ((await readActiveAgentActivity(tx, serverId)).activities.find(
                              (activity) =>
                                  activity.agentId === input.agentId &&
                                  activity.runId === input.runId
                          ) ?? null)
                        : null,
                plan:
                    state?.activeRunId === input.runId
                        ? await this.planDispatch(tx, input.agentId)
                        : null,
                state,
            };
        });
        const state = stateAndPlan?.state;
        if (stateAndPlan?.acceptedActivity) {
            const { runStartedAt: _runStartedAt, ...activity } = stateAndPlan.acceptedActivity;
            publishCommittedAgentActivity(activity);
        }
        if (state?.activeRunId === input.runId) {
            publishAgentLifecycle({
                agentId: input.agentId,
                chatId: state.activeRunChatId,
                phase: 'reading',
                runId: input.runId,
                serverId: state.serverId,
            });
        }
        this.emit(stateAndPlan?.plan ?? null);
    }

    async onNoticeAck(input: { agentId: string; runId: string; workIds: string[] }) {
        await consumeNoticeAck(this.db, this.runtime, input);
    }

    async onTurnSettled(computerId: string, summary: AgentTurnSummary): Promise<void> {
        await this.onHostedTurnSettled({ kind: 'runner', machineId: computerId }, summary);
    }

    async onHostedTurnSettled(host: AgentLoopHost, summary: AgentTurnSummary): Promise<void> {
        const recordingComputerId =
            host.machineId ?? (await readAgentDispatchConfig(this.db, summary.agentId))?.computerId;
        if (recordingComputerId) {
            await recordAgentTurnSummary(this.db, recordingComputerId, summary);
        }
        const serverId = await store.readAgentServerId(this.db, summary.agentId);
        if (!serverId) {
            return;
        }
        await recordReminderWakeUsage(
            this.db,
            { agentId: summary.agentId, runId: summary.runId, serverId },
            summary.tokenUsage
        );
        if (summary.failureKind === 'session-resume' && !summary.outputProduced) {
            const recovery = await this.db.transaction(async (tx) => {
                const state = await this.lockSettlingRun(tx, host, serverId, summary);
                if (!state) {
                    return null;
                }
                const recovered = await recoverSessionResume(tx, { serverId, state, summary });
                return { ...recovered, plan: await this.planDispatch(tx, summary.agentId) };
            });
            if (!recovery) {
                return;
            }
            publishRealtime(recovery.claimEvents);
            if (recovery.activity) {
                publishCommittedAgentActivity(recovery.activity);
            }
            if (isConfigured(recovery.config)) {
                this.transport.send(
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
            this.emit(recovery.plan);
            await this.advanceMachineChange(summary.agentId);
            return;
        }
        const settlement = await this.db.transaction(async (tx) => {
            const state = await this.lockSettlingRun(tx, host, serverId, summary);
            if (!state) {
                return null;
            }
            const settled = await settleRun(tx, { serverId, state, summary });
            return {
                ...settled,
                plan:
                    summary.status === 'completed' || 'memoryTidyFailed' in settled
                        ? await this.planDispatch(tx, summary.agentId)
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
            sendDeferredConfiguration(this.transport, summary.agentId, settlement.configuration);
        }
        publishAgentLifecycle({
            agentId: summary.agentId,
            chatId: settlement.chatId,
            outcome: summary.status,
            phase: 'settled',
            runId: summary.runId,
            serverId,
        });
        this.emit(settlement.plan);
        if (settlement.crewFinish) {
            await this.dispatchAgent(settlement.crewFinish.agentId, settlement.crewFinish.serverId);
        }
        await this.advanceMachineChange(summary.agentId);
    }

    async onComputerReconnect(computerId: string): Promise<void> {
        await reconcileComputerAgents(this.machineDeps(), computerId);
        await advancePendingMachines(this.machineDeps(), { fromComputerId: computerId });
    }

    async onRunnerReconnect(): Promise<void> {
        await dispatchEach(
            {
                dispatchAgent: (agentId, serverId) =>
                    this.dispatchAgent(agentId, serverId, { resendActive: true }),
            },
            await listActiveRunAgents(this.db)
        );
        await this.sweep();
    }

    retireAgent(input: { agentId: string; serverId: string }) {
        return retireOnServerComputers(this.db, this.transport, input);
    }

    async applyAgentConfiguration(input: {
        agent: Agent;
        rotation: AgentConfigurationRotation | null;
    }): Promise<void> {
        await applyConfiguration(
            {
                configure: (request) => this.configureAgent(request),
                dispatchAgent: (agentId, serverId) => this.dispatchAgent(agentId, serverId),
                route: this.route,
            },
            input
        );
    }

    async configureAgent(input: AgentConfigureRequest): Promise<void> {
        await sendAgentConfiguration(this.db, this.transport, input);
    }

    async dispatchReminderScript(input: { command: ReminderScriptCommand; computerId: string }) {
        await sendReminderScript(this.db, this.transport, input.computerId, input.command);
    }

    async onReminderScriptResult(computerId: string, result: ReminderScriptResult): Promise<void> {
        await settleReminderScript(
            this.db,
            computerId,
            result,
            async (tx, input) => await this.enqueue(tx, input)
        );
        await this.advanceMachineChange(result.agentId);
        const serverId = await store.readAgentServerId(this.db, result.agentId);
        if (serverId) {
            await this.dispatchAgent(result.agentId, serverId);
        }
    }

    async sweep(): Promise<void> {
        await advancePendingMachines(this.machineDeps());
        await dispatchEach(this, await store.listDispatchCandidates(this.db));
    }

    private async planDispatch(
        tx: HausDatabase,
        agentId: string,
        options?: DispatchOptions
    ): Promise<DispatchPlan | null> {
        const plan = await this.planDispatchFrame(tx, agentId, options);
        return plan ? await this.route.bindRunCredential(tx, plan) : null;
    }

    private async planDispatchFrame(
        tx: HausDatabase,
        agentId: string,
        options?: DispatchOptions
    ): Promise<DispatchPlan | null> {
        const state = await store.readDeliveryState(tx, agentId);
        const config = await readAgentDispatchConfig(tx, agentId);
        if (!(state && isConfigured(config)) || state.stopped) {
            return null;
        }
        if (!(await this.route.canStart(tx, agentId))) {
            return null;
        }
        await markCursorSubsumedSeen(tx, { agentId, serverId: state.serverId });
        if (state.activeRunId && state.activeRunComputerId) {
            if (!state.acceptedAt || options?.resendActive) {
                await store.markDispatched(tx, { agentId, runId: state.activeRunId });
                const frame = await startFrame(tx, state, config);
                if (await abandonsResentRun(tx, { agentId, frame, serverId: state.serverId })) {
                    const activity = await appendServerAgentActivity(tx, {
                        agentId,
                        category: 'working',
                        phase: 'failed',
                        runId: state.activeRunId,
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
                        runId: state.activeRunId,
                        serverId: state.serverId,
                    });
                    await store.clearActiveRun(tx, agentId);
                    const next = await this.planDispatchFrame(tx, agentId);
                    if (next) {
                        return {
                            ...next,
                            activities: [
                                ...(activity ? [activity] : []),
                                ...(next.activities ?? []),
                            ],
                            configuration: configuration ?? next.configuration,
                        };
                    }
                    return {
                        activities: activity ? [activity] : [],
                        computerId: state.activeRunComputerId,
                        configuration: configuration ?? undefined,
                        frame,
                        serverId: state.serverId,
                        suppressSend: true,
                    };
                }
                return {
                    computerId: state.activeRunComputerId,
                    frame,
                    serverId: state.serverId,
                };
            }
            const yielded = await yieldMemoryTidy(tx, state);
            if (yielded) {
                return planAfterYield(yielded, await this.planDispatchFrame(tx, agentId));
            }
            const notice = await planBusyNotice(tx, {
                agentId,
                runId: state.activeRunId,
                serverId: state.serverId,
            });
            return notice
                ? {
                      computerId: state.activeRunComputerId,
                      frame: notice,
                      serverId: state.serverId,
                  }
                : null;
        }
        if (await this.holdsNewRun(tx, state)) {
            return null;
        }
        const { candidates, lead: preferred, mayLead } = await readDrainCandidates(tx, agentId);
        if (!preferred) {
            return null;
        }
        const chainTurns = await restartIdleAgentChain(tx, agentId, state.agentChainTurns);
        const drain = { agentId, candidates, chainTurns, lead: preferred };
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
        };
    }

    private async lockSettlingRun(
        tx: HausDatabase,
        host: AgentLoopHost,
        serverId: string,
        summary: AgentTurnSummary
    ) {
        await lockServerRow(tx, serverId);
        const state = await store.readDeliveryState(tx, summary.agentId);
        return state?.activeRunId === summary.runId &&
            this.route.hosts(state.activeRunComputerId, host)
            ? state
            : null;
    }

    private emit(plan: DispatchPlan | null): void {
        if (!plan) {
            return;
        }
        publishRealtime(plan.startEvents ?? []);
        for (const activity of plan.activities ?? []) {
            if (activity.category === 'starting_work' && activity.phase === 'started') {
                continue;
            }
            publishCommittedAgentActivity(activity);
        }
        if (plan.configuration) {
            sendDeferredConfiguration(
                this.transport,
                plan.configuration.agentId,
                plan.configuration
            );
        }
        stopYieldedTidy(this.route, plan);
        if (plan.suppressSend) {
            return;
        }
        if (
            !this.route.send(
                this.route.hostOf(plan.computerId),
                plan.frame,
                plan.placementGeneration
            )
        ) {
            return;
        }
        const start = startOf(plan.frame);
        if (start) {
            publishAgentLifecycle({
                agentId: start.agentId,
                chatId: start.chatId,
                phase: 'working',
                runId: start.runId,
                serverId: plan.serverId,
            });
        }
    }

    private async killActiveRun(
        input: { agentId: string; serverId: string },
        options?: { stop: boolean }
    ) {
        await killActiveRun(
            { db: this.db, route: this.route, transport: this.transport },
            input,
            options
        );
    }

    private async holdsNewRun(tx: HausDatabase, state: store.AgentDeliveryRow) {
        const isOnline = (computerId: string) => this.transport.isOnline(computerId);
        return isBackedOff(state) || (await machineChangeHolds(tx, { ...state, isOnline }));
    }

    private machineDeps() {
        return {
            db: this.db,
            dispatchAgent: (agentId: string, serverId: string) =>
                this.dispatchAgent(agentId, serverId),
            fences: this.fences,
            transport: this.transport,
        } satisfies MachineChangeDeps;
    }
}
