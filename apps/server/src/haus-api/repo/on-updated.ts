import { realtimeSubscription } from '../../realtime/subscription.ts';
import { repoUpdatedTopic } from '../../realtime/topics.ts';

export const onRepoUpdatedProcedure = realtimeSubscription({ topic: repoUpdatedTopic });
