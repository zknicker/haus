import { realtimeSubscription } from '../../realtime/subscription.ts';
import { chatReadTopic } from '../../realtime/topics.ts';

export const onChatReadProcedure = realtimeSubscription({ topic: chatReadTopic });
