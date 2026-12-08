import { canSeeChat } from '../../realtime/chat-visibility.ts';
import { realtimeSubscription } from '../../realtime/subscription.ts';
import { imageGenerationUpdatedTopic } from '../../realtime/topics.ts';
import { createRouter } from '../trpc.ts';

export const imageGenerationRouter = createRouter({
    onUpdated: realtimeSubscription({
        deliver: canSeeChat,
        topic: imageGenerationUpdatedTopic,
    }),
});
