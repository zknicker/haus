import { realtimeSubscription } from '../../realtime/subscription.ts';
import { taskWorkspaceChangedTopic } from '../../realtime/topics.ts';

export const onTaskWorkspaceChangedProcedure = realtimeSubscription({
    topic: taskWorkspaceChangedTopic,
});
