import type {
    Agent,
    AgentTurnSummary,
    ReminderScriptCommand,
    ReminderScriptResult,
} from '@haus/api';
import { hausAgentVersion } from '@haus/api';
import type { EffectRuntime } from '@haus/effect';
import type { MachineChangeStep } from '../agent-machine/advance-machine-change.ts';
import {
    advanceAgentMachine,
    advancePendingMachines,
    commitMachineSteps,
    type MachineChangeDeps,
} from '../agent-machine/machine-change-delivery.ts';
import { type MachineFences, unfencedMachines } from '../agent-machine/machine-change-effects.ts';
import { retireOnServerComputers } from '../computers/agent-retirement.ts';
import { listIdleCandidates } from '../issues/idle-issue-pickup.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { settleReminderScript } from '../reminders/reminder-script-delivery.ts';
import { sendReminderScript } from '../reminders/reminder-script-placement.ts';
import type { AgentConfigurationRotation } from '../server-agents/configure-agent.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { listActiveRunAgents } from './active-runs.ts';
import { resetAgent } from './agent-reset.ts';
import { reconcileComputerAgents } from './computer-reconnect.ts';
import { applyConfiguration, sendAgentConfiguration } from './configuration-apply.ts';
import { type AgentConfigureRequest, readAgentDispatchConfig } from './dispatch-config.ts';
import { dispatchEach } from './dispatch-each.ts';
import { emitDispatchPlan } from './dispatch-emit.ts';
import {
    type DeliveryTransport,
    type DispatchOptions,
    type DispatchPlan,
    planDispatch,
} from './dispatch-plan.ts';
import { traceAgentDispatch } from './dispatch-telemetry.ts';
import type { EnqueueInput } from './enqueue-input.ts';
import * as failureHold from './failure-hold.ts';
import { settleHostedTurn } from './hosted-turn-settlement.ts';
import { inboxWork } from './inbox-work.ts';
import { killActiveRun } from './kill-active-run.ts';
import { type AgentLoopHost, AgentLoopRoute, offlineRunner, type RunnerWire } from './loop-host.ts';
import { consumeNoticeAck } from './notice-ack.ts';
import type { AgentResetRequest } from './reset-transaction.ts';
import { acceptRun } from './run-acceptance.ts';
import * as store from './store.ts';
import { isolateUnrenderableItems } from './undeliverable-items.ts';
export type { DeliveryTransport, DispatchPlan } from './dispatch-plan.ts';

export class AgentDelivery {
    private readonly wakePauseLifts = new failureHold.WakePauseLifts();
    readonly route: AgentLoopRoute;

    constructor(
        private readonly db: HausDatabase,
        private readonly transport: DeliveryTransport,
        readonly runtime?: EffectRuntime<never>,
        private readonly runner: RunnerWire = offlineRunner,
        private readonly fences: MachineFences = unfencedMachines
    ) {
        this.route = new AgentLoopRoute(transport, runner);
    }

    async advanceMachineChange(agentId: string) {
        await advanceAgentMachine(this.machineDeps(), { agentId });
    }

    async commitMachineSteps(steps: readonly MachineChangeStep[]) {
        await commitMachineSteps(this.machineDeps(), steps);
    }

    async enqueue(tx: HausDatabase, input: EnqueueInput) {
        const source = input.source ?? 'human';
        await inboxWork.enqueue(tx, { ...input, source });
        if (source === 'human') {
            await failureHold.releaseHoldsForHuman(tx, input, this.wakePauseLifts);
        }
    }

    async deliver(input: EnqueueInput) {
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

    async dispatchAgent(agentId: string, serverId: string, options?: DispatchOptions) {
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

    async stop(input: { agentId: string; serverId: string }) {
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

    async interrupt(input: { agentId: string; serverId: string }) {
        await this.killActiveRun(input);
        await this.dispatchAgent(input.agentId, input.serverId);
    }

    async start(input: { agentId: string; serverId: string }) {
        const plan = await this.db.transaction(async (tx) => {
            await lockServerRow(tx, input.serverId);
            await store.setStopped(tx, { ...input, stopped: false });
            await failureHold.clearDeliveryFailures(tx, input.agentId);
            await store.clearInboxNotices(tx, { agentId: input.agentId });
            return this.planDispatch(tx, input.agentId);
        });
        this.emit(plan);
    }

    async restart(input: { agentId: string; serverId: string }) {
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

    async onAck(input: { agentId: string; runId: string }) {
        await acceptRun(this.db, this.route, this.transport, input);
    }

    async onNoticeAck(input: { agentId: string; runId: string; workIds: string[] }) {
        await consumeNoticeAck(this.db, this.runtime, input);
    }

    async onTurnSettled(computerId: string, summary: AgentTurnSummary) {
        await this.onHostedTurnSettled({ kind: 'runner', machineId: computerId }, summary);
    }

    async onHostedTurnSettled(host: AgentLoopHost, summary: AgentTurnSummary) {
        await settleHostedTurn(
            {
                advanceMachineChange: (agentId) => this.advanceMachineChange(agentId),
                db: this.db,
                dispatchAgent: (agentId, serverId) => this.dispatchAgent(agentId, serverId),
                route: this.route,
                transport: this.transport,
            },
            host,
            summary
        );
    }

    async onComputerReconnect(computerId: string) {
        await reconcileComputerAgents(this.machineDeps(), computerId);
        await advancePendingMachines(this.machineDeps(), { fromComputerId: computerId });
    }

    async onRunnerReconnect() {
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
    }) {
        await applyConfiguration(
            {
                configure: (request) => this.configureAgent(request),
                dispatchAgent: (agentId, serverId) => this.dispatchAgent(agentId, serverId),
                route: this.route,
            },
            input
        );
    }

    async configureAgent(input: AgentConfigureRequest) {
        await sendAgentConfiguration(this.db, this.transport, input);
    }

    async dispatchReminderScript(input: { command: ReminderScriptCommand; computerId: string }) {
        await sendReminderScript(this.db, this.transport, input.computerId, input.command);
    }

    async onReminderScriptResult(computerId: string, result: ReminderScriptResult) {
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

    async sweep() {
        await advancePendingMachines(this.machineDeps());
        await dispatchEach(this, await store.listDispatchCandidates(this.db));
        if (this.runner.agentVersion === hausAgentVersion && this.runner.isOnline()) {
            await dispatchEach(this, await listIdleCandidates(this.db), { idlePickup: true });
        }
    }

    private async planDispatch(tx: HausDatabase, agentId: string, options?: DispatchOptions) {
        return await planDispatch(tx, this.route, this.transport, agentId, options);
    }

    private emit(plan: DispatchPlan | null) {
        emitDispatchPlan(this.route, this.transport, plan);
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
