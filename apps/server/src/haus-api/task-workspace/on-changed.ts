import { realtimeSubscription } from '../../realtime/subscription.ts';
import { taskWorkspaceChangedTopic } from '../../realtime/topics.ts';
import { canSeeWorkspace } from '../../task-workspace/workspace-access.ts';

export const onTaskWorkspaceChangedProcedure = realtimeSubscription({
    deliver: canSeeWorkspace,
    topic: taskWorkspaceChangedTopic,
});
