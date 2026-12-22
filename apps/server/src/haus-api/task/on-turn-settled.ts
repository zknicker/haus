import { realtimeSubscription } from '../../realtime/subscription.ts';
import { taskTurnSettledTopic } from '../../realtime/topics.ts';

export const onTaskTurnSettledProcedure = realtimeSubscription({ topic: taskTurnSettledTopic });
