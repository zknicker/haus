import { canSeeChat } from '../../realtime/chat-visibility.ts';
import { realtimeSubscription } from '../../realtime/subscription.ts';
import { chatLifecycleTopic } from '../../realtime/topics.ts';

export const onChatLifecycleProcedure = realtimeSubscription({
    deliver: async (access, event) =>
        event.action === 'deleted' || (await canSeeChat(access, event)),
    topic: chatLifecycleTopic,
});
