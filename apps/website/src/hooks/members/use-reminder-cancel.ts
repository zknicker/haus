import type { Reminder } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';

export function useReminderCancel(serverId: string, agentId: string) {
    const utils = hausTrpc.useUtils();
    const mutation = hausTrpc.reminder.cancel.useMutation({
        onSettled: async () =>
            await Promise.all([
                utils.reminder.history.invalidate({ agentId, serverId }),
                utils.reminder.list.invalidate({ agentId, serverId }),
            ]),
    });

    return {
        ...mutation,
        cancel: (reminder: Pick<Reminder, 'id' | 'version'>) =>
            mutation.mutateAsync({
                commandId: crypto.randomUUID(),
                expectedVersion: reminder.version,
                reminderId: reminder.id,
                serverId,
            }),
    };
}
