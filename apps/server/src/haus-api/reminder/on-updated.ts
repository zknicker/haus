import { realtimeSubscription } from '../../realtime/subscription.ts';
import { reminderUpdatedTopic } from '../../realtime/topics.ts';

export const onReminderUpdatedProcedure = realtimeSubscription({
    authorize: {
        allows: (role) => role === 'owner' || role === 'admin',
        message: 'Only Owners and Admins can follow reminder changes.',
    },
    topic: reminderUpdatedTopic,
});
