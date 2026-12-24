import type { TaskListItem } from '@haus/api';
import { AlertCircleIcon, GitPullRequestIcon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import { TaskActivityMark } from '../tasks/task-activity-glyph.tsx';
import type { TaskMark } from '../tasks/task-progress.ts';
import { WorkingBuddy } from './working-buddy.tsx';

export function TaskRowMark({
    captainId,
    label,
    mark,
    rowId,
    serverId,
}: {
    captainId: TaskListItem['captainId'];
    label: string;
    mark: TaskMark;
    rowId: string;
    serverId: string;
}) {
    if (mark === 'working') {
        return <WorkingBuddy captainId={captainId} rowId={rowId} serverId={serverId} />;
    }
    return (
        <span aria-label={label} className="task-row-mark" data-mark={mark} role="img">
            {mark === 'failed' || mark === 'waiting' ? (
                <TaskActivityMark activity={mark} />
            ) : mark === 'idle' ? null : (
                <Icon
                    aria-hidden="true"
                    icon={mark === 'attention' ? AlertCircleIcon : GitPullRequestIcon}
                />
            )}
        </span>
    );
}
