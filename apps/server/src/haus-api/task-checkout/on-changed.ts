import { canSeeTask } from '../../computers/task-computer.ts';
import { realtimeSubscription } from '../../realtime/subscription.ts';
import { taskCheckoutsChangedTopic } from '../../realtime/topics.ts';

export const onTaskCheckoutsChangedProcedure = realtimeSubscription({
    deliver: canSeeTask,
    topic: taskCheckoutsChangedTopic,
});
