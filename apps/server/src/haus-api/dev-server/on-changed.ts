import { canSeeDevServers } from '../../dev-servers/dev-server-access.ts';
import { realtimeSubscription } from '../../realtime/subscription.ts';
import { devServersChangedTopic } from '../../realtime/topics.ts';

export const onDevServersChangedProcedure = realtimeSubscription({
    deliver: canSeeDevServers,
    topic: devServersChangedTopic,
});
