import type { HausDatabase } from '../postgres/connection.ts';
import { readActiveAgentActivity } from '../server-agents/agent-activity-history.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { publishCommittedAgentActivity } from './activity-events.ts';
import { emitDispatchPlan } from './dispatch-emit.ts';
import { type DeliveryTransport, planDispatch } from './dispatch-plan.ts';
import { publishAgentLifecycle } from './lifecycle.ts';
import { AgentLoopRoute } from './loop-host.ts';
import * as store from './store.ts';

export async function acceptRun(
    db: HausDatabase,
    route: AgentLoopRoute,
    transport: DeliveryTransport,
    input: { agentId: string; runId: string }
) {
    const stateAndPlan = await db.transaction(async (tx) => {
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
                              activity.agentId === input.agentId && activity.runId === input.runId
                      ) ?? null)
                    : null,
            plan:
                state?.activeRunId === input.runId
                    ? await planDispatch(tx, route, transport, input.agentId)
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
    emitDispatchPlan(route, transport, stateAndPlan?.plan ?? null);
}
