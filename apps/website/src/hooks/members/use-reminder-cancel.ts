import type { Reminder } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { changeItem, shown, useInstantWrite } from '../../lib/instant-write.ts';

export function useReminderCancel(serverId: string) {
    const { client } = hausTrpc.useUtils();
    const { error, reset, write } = useInstantWrite('inline');

    return {
        cancel: ({ id, version }: Pick<Reminder, 'id' | 'version'>) =>
            write({
                field: 'status',
                record: `reminder:${id}`,
                send: () =>
                    client.reminder.cancel.mutate({
                        commandId: crypto.randomUUID(),
                        expectedVersion: version,
                        reminderId: id,
                        serverId,
                    }),
                shows: [
                    shown(hausTrpc.reminder.list, { serverId }, (reminders) =>
                        changeItem(
                            reminders,
                            (reminder) => reminder.id === id,
                            (reminder) => ({ ...reminder, status: 'canceled' as const })
                        )
                    ),
                ],
            }),
        error,
        reset,
    };
}
