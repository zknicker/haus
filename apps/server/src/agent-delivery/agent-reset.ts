import type { HausDatabase } from '../postgres/connection.ts';
import { publishRealtime } from '../realtime/topic.ts';
import { artifactUpdatedTopic } from '../realtime/topics.ts';
import { publishCommittedAgentActivity } from './activity-events.ts';
import { sendDeferredConfiguration } from './deferred-configuration.ts';
import type { DeliveryTransport } from './delivery.ts';
import { publishAgentLifecycle } from './lifecycle.ts';
import type { AgentLoopRoute } from './loop-host.ts';
import { type AgentResetRequest, resetInTransaction } from './reset-transaction.ts';

export async function resetAgent(
    deps: { db: HausDatabase; route: AgentLoopRoute; transport: DeliveryTransport },
    input: AgentResetRequest
) {
    const result = await resetInTransaction(deps.db, input);
    if (result.deletedArtifacts > 0) {
        artifactUpdatedTopic.announce({ artifactId: null, serverId: input.serverId });
    }
    publishRealtime(result.claimEvents);
    if (result.activity) {
        publishCommittedAgentActivity(result.activity);
    }
    if (!result.computerId) {
        return;
    }
    if (result.runId) {
        publishAgentLifecycle({
            agentId: input.agentId,
            chatId: result.chatId,
            outcome: 'stopped',
            phase: 'settled',
            runId: result.runId,
            serverId: input.serverId,
        });
        deps.route.send(deps.route.hostOf(result.computerId), {
            agentId: input.agentId,
            runId: result.runId,
            type: 'stop',
        });
    }
    if (result.configuration) {
        sendDeferredConfiguration(deps.transport, input.agentId, result.configuration);
    }
    const reset = { kind: input.kind, sessionGeneration: result.sessionGeneration };
    deps.transport.send(result.computerId, {
        ...reset,
        agentId: input.agentId,
        type: 'agent-reset',
    });
    deps.route.toRunner({ ...reset, agentId: input.agentId, type: 'agent-reset' });
}
