import { canSeeChat } from '../../realtime/chat-visibility.ts';
import { realtimeSubscription } from '../../realtime/subscription.ts';
import { decisionChangedTopic } from '../../realtime/topics.ts';

export const onDecisionChangedProcedure = realtimeSubscription({
    deliver: canSeeChat,
    topic: decisionChangedTopic,
});
