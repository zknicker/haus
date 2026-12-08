import { realtimeSubscription } from '../../realtime/subscription.ts';
import { serverUpdatedTopic } from '../../realtime/topics.ts';

export const onServerUpdatedProcedure = realtimeSubscription({ topic: serverUpdatedTopic });
