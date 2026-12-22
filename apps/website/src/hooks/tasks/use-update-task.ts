import type { TaskUpdateInput } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { savedOrThrow, useInstantWrite } from '../../lib/instant-write.ts';
import { savedTaskShown, taskShown, type TaskVersion } from './task-cache.ts';

export function useUpdateTask() {
    const { client } = hausTrpc.useUtils();
    const { error, reset, write } = useInstantWrite('inline');
    const update = (task: TaskVersion, patch: TaskUpdateInput['patch']) =>
        savedOrThrow(
            write({
                field: Object.keys(patch).join(),
                record: `task:${task.id}`,
                send: (expectedVersion) =>
                    client.task.update.mutate({
                        expectedVersion,
                        patch,
                        serverId: task.serverId,
                        taskId: task.id,
                    }),
                saved: (answer) => savedTaskShown(answer.task),
                shows: taskShown(task, (current) => ({ ...current, ...patch })),
                version: { expected: task.version, of: (answer) => answer.task.version },
            })
        );
    return { error, reset, update };
}
