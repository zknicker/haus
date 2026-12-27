import { publishCommittedAgentActivity } from '../agent-delivery/activity-events.ts';
import type { AgentDelivery } from '../agent-delivery/delivery.ts';
import { publishAgentLifecycle } from '../agent-delivery/lifecycle.ts';
import type { SendAgentMessageResult } from '../chats/send-agent-message.ts';
import type { ResolvedRunner } from '../computers/runner-credentials.ts';
import { publishRealtime } from '../realtime/topic.ts';
import type { ServerPostCommitWork } from '../server-post-commit-work.ts';

export async function announceAgentSend(
    options: { agentDelivery: AgentDelivery; postCommitWork: ServerPostCommitWork },
    runner: Pick<ResolvedRunner, 'agentId' | 'runId' | 'serverId'>,
    sent: { chatId: string; compositionId: string | undefined; result: SendAgentMessageResult }
) {
    const { chatId, compositionId, result } = sent;
    const { agentId, runId, serverId } = runner;
    for (const activity of result.activities) {
        publishCommittedAgentActivity(activity);
    }
    publishAgentLifecycle({
        agentId,
        chatId,
        compositionId: compositionId ?? runId,
        phase: 'sending',
        runId,
        serverId,
        text: result.message.content,
    });
    publishAgentLifecycle({ agentId, chatId, phase: 'working', runId, serverId });
    publishRealtime(result.events);
    await options.postCommitWork.wakeAgents(options.agentDelivery, result.wakes);
}
