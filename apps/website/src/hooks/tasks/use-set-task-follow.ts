import { showTaskUpdateError } from '../../features/tasks/task-update-error.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { useInstantWrite } from '../../lib/instant-write.ts';
import { taskShown, type TaskVersion } from './task-cache.ts';

export function useSetTaskFollow(task: Omit<TaskVersion, 'version'>) {
    const { client } = hausTrpc.useUtils();
    const { write } = useInstantWrite(showTaskUpdateError);
    const { id: taskId, serverId } = task;
    return (followed: boolean) =>
        write({
            field: 'followed',
            record: `taskFollow:${taskId}`,
            send: () => client.task.setFollow.mutate({ followed, serverId, taskId }),
            shows: taskShown(task, (current) => ({ ...current, followed })),
        });
}
