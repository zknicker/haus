import { stopYieldedTidy } from '../memory-tidy/memory-tidy-yield.ts';
import { publishRealtime } from '../realtime/topic.ts';
import { publishCommittedAgentActivity } from './activity-events.ts';
import { sendDeferredConfiguration } from './deferred-configuration.ts';
import type { DeliveryTransport, DispatchPlan } from './dispatch-plan.ts';
import { publishAgentLifecycle } from './lifecycle.ts';
import { AgentLoopRoute, startOf } from './loop-host.ts';

export function emitDispatchPlan(
    route: AgentLoopRoute,
    transport: DeliveryTransport,
    plan: DispatchPlan | null
) {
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
        sendDeferredConfiguration(transport, plan.configuration.agentId, plan.configuration);
    }
    stopYieldedTidy(route, plan);
    if (plan.suppressSend) {
        return;
    }
    if (!route.send(route.hostOf(plan.computerId), plan.frame, plan.placementGeneration)) {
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
