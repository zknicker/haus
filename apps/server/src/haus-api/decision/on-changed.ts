import type { DecisionChangedEvent } from '@haus/api';
import { canSeeChat } from '../../realtime/chat-visibility.ts';
import type { RealtimeAccess } from '../../realtime/subscription.ts';
import { realtimeSubscription } from '../../realtime/subscription.ts';
import { decisionChangedTopic } from '../../realtime/topics.ts';

export const onDecisionChangedProcedure = realtimeSubscription({
    deliver: reachesViewer,
    topic: decisionChangedTopic,
});

async function reachesViewer(access: RealtimeAccess, event: DecisionChangedEvent) {
    return event.addresseeUserId === access.member.id || (await canSeeChat(access, event));
}
