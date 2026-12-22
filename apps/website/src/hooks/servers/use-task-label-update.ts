import type { TaskLabel } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { changeItem, savedOrThrow, shown, useInstantWrite } from '../../lib/instant-write.ts';

export function useTaskLabelUpdate(serverId: string, labelId: string) {
    const { client } = hausTrpc.useUtils();
    const { error, write } = useInstantWrite('inline');
    const save = (field: 'color' | 'name', change: Partial<TaskLabel>) =>
        write({
            field,
            record: `taskLabel:${labelId}`,
            send: () => client.taskLabel.update.mutate({ ...change, labelId, serverId }),
            shows: [
                shown(hausTrpc.taskLabel.list, { serverId }, (labels) =>
                    changeItem(
                        labels,
                        ({ id }) => id === labelId,
                        (label) => ({ ...label, ...change })
                    )
                ),
            ],
        });

    return {
        error,
        rename: (name: string) => savedOrThrow(save('name', { name })),
        setColor: (color: TaskLabel['color']) => void save('color', { color }),
    };
}
