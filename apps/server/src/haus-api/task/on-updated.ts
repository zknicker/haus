import { realtimeSubscription } from '../../realtime/subscription.ts';
import { taskUpdatedTopic } from '../../realtime/topics.ts';

export const onTaskUpdatedProcedure = realtimeSubscription({ topic: taskUpdatedTopic });
