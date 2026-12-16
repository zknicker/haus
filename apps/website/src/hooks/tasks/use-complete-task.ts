import type { Task } from '@haus/api';
import { useQueryClient } from '@tanstack/react-query';
import { showTaskUpdateError } from '../../features/tasks/task-update-error.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { useIssueList } from '../issues/use-issue-list.ts';
import { writeTaskResult } from './task-cache.ts';

export function useCompleteTask(task: Pick<Task, 'id' | 'serverId' | 'version'>) {
    const client = useQueryClient();
    const issues = useIssueList(task.serverId, {});
    const mutation = hausTrpc.task.complete.useMutation({
        onSuccess: ({ task: updated }) => writeTaskResult(client, updated),
        onError: showTaskUpdateError,
    });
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
        pending: mutation.isPending,
        submit: () =>
            mutation.mutate({
                serverId: task.serverId,
                taskId: task.id,
                expectedVersion: task.version,
                issue: issue ? { id: issue.id, version: issue.version } : null,
            }),
    };
}
