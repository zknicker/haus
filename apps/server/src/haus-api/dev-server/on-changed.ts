import { canSeeTask } from '../../computers/task-computer.ts';
import { realtimeSubscription } from '../../realtime/subscription.ts';
import { devServersChangedTopic } from '../../realtime/topics.ts';

export const onDevServersChangedProcedure = realtimeSubscription({
    deliver: canSeeTask,
    topic: devServersChangedTopic,
});
