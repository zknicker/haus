import type { Task, TaskActivity } from '@haus/api';
import { taskActivityLabel } from './task-activity.tsx';
import './task-activity-glyph.css';

export function TaskActivityGlyph({ task }: { task: Pick<Task, 'activity' | 'archivedAt'> }) {
    const archived = task.archivedAt !== null;
    const activity = taskActivityLabel(task);
    return (
        <span
            aria-label={archived ? `Archived, last activity: ${activity}` : activity}
            className="task-activity-glyph"
            data-archived={archived || undefined}
            role="img"
        >
            <TaskActivityMark activity={task.activity} />
        </span>
    );
}

export function TaskActivityMark({ activity }: { activity: TaskActivity }) {
    return (
        <span aria-hidden="true" className="task-activity-mark" data-activity={activity}>
            {cells.map((cell) => (
                <span key={cell} />
            ))}
        </span>
    );
}

const cells = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
