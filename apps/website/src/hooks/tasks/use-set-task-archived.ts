import { showTaskUpdateError } from '../../features/tasks/task-update-error.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { useInstantWrite } from '../../lib/instant-write.ts';
import { savedTaskShown, taskArchivedShown, type TaskVersion } from './task-cache.ts';

export function useSetTaskArchived() {
    const { client } = hausTrpc.useUtils();
    const { write } = useInstantWrite(showTaskUpdateError);
    return (task: TaskVersion, archived: boolean) =>
        write({
            field: 'archived',
            record: `task:${task.id}`,
            send: (expectedVersion) =>
                client.task[archived ? 'archive' : 'unarchive'].mutate({
                    expectedVersion,
                    serverId: task.serverId,
                    taskId: task.id,
                }),
            saved: (answer) => savedTaskShown(answer.task),
            shows: taskArchivedShown(task, archived),
            version: { expected: task.version, of: (answer) => answer.task.version },
        });
}
