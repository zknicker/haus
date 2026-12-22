import { showTaskUpdateError } from '../../features/tasks/task-update-error.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { useInstantWrite } from '../../lib/instant-write.ts';
import { patchedIssueShown } from '../issues/issue-cache.ts';
import { useIssueList } from '../issues/use-issue-list.ts';
import { savedTaskShown, taskArchivedShown, type TaskVersion } from './task-cache.ts';

export function useCompleteTask(task: TaskVersion) {
    const { client } = hausTrpc.useUtils();
    const { write } = useInstantWrite(showTaskUpdateError);
    const issues = useIssueList(task.serverId, {});
    const assigned = issues.data?.filter(
        (issue) =>
            issue.state.type === 'open' &&
            issue.assignee?.kind === 'task' &&
            issue.assignee.taskId === task.id
    );
    if (!assigned || issues.error || assigned.length > 1) {
        return null;
    }
    const [issue] = assigned;
    return {
        label: issue ? 'Complete ' + issue.code + ' and archive' : 'Complete and archive',
        submit: () =>
            write({
                field: 'archived',
                record: `task:${task.id}`,
                send: (expectedVersion) =>
                    client.task.complete.mutate({
                        expectedVersion,
                        issue: issue ? { id: issue.id, version: issue.version } : null,
                        serverId: task.serverId,
                        taskId: task.id,
                    }),
                saved: (answer) => [
                    ...savedTaskShown(answer.task),
                    ...(issue ? patchedIssueShown(issue, { state: 'done' }) : []),
                ],
                shows: [
                    ...taskArchivedShown(task, true),
                    ...(issue ? patchedIssueShown(issue, { state: 'done' }) : []),
                ],
                version: { expected: task.version, of: (answer) => answer.task.version },
            }),
    };
}
