import type { Issue } from '@haus/api';
import { useTaskList } from '../../hooks/tasks/use-task-list.ts';
import { taskProgress } from '../tasks/task-progress.ts';

export function IssueProgress({ issue }: { issue: Issue }) {
    const { data } = useTaskList(
        issue.serverId,
        {},
        { enabled: issue.taskIds.length > 0 && issue.state.type === 'open' }
    );
    if (!issue.taskIds.length || issue.state.type === 'closed') {
        return null;
    }
    const updates = data
        ?.filter((task) => issue.taskIds.includes(task.id))
        .map((task) => taskProgress(task));
    const failure = updates?.find((update) => update.group === 'attention');
    const update = failure ?? updates?.find((item) => item.detail);
    if (!update?.detail) {
        return null;
    }
    return (
        <span className={failure ? 'text-danger text-xs' : 'text-muted text-xs'}>
            {update.detail}
        </span>
    );
}

export function LinkedTaskCount({ count }: { count: number }) {
    return count ? (
        <span className="text-muted shrink-0 text-xs">
            {count} {count === 1 ? 'task' : 'tasks'}
        </span>
    ) : null;
}
