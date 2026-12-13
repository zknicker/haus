import { realtimeSubscription } from '../../realtime/subscription.ts';
import { taskCreatedTopic } from '../../realtime/topics.ts';

export const onTaskCreatedProcedure = realtimeSubscription({ topic: taskCreatedTopic });
