import { hausTrpc } from '../../lib/haus-server.tsx';
import { removeItem, shown, useInstantWrite } from '../../lib/instant-write.ts';

export function useTaskLabelDelete(serverId: string) {
    const { client } = hausTrpc.useUtils();
    const { error, write } = useInstantWrite('inline');

    return {
        error,
        remove: (labelId: string) =>
            void write({
                field: 'exists',
                record: `taskLabel:${labelId}`,
                send: () => client.taskLabel.delete.mutate({ labelId, serverId }),
                shows: [
                    shown(hausTrpc.taskLabel.list, { serverId }, (labels) =>
                        removeItem(labels, ({ id }) => id === labelId)
                    ),
                ],
            }),
    };
}
