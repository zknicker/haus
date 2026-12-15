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
        <svg
            aria-hidden="true"
            className="task-activity-mark"
            data-activity={activity}
            fill="none"
            height="16"
            stroke="currentColor"
            viewBox="0 0 16 16"
            width="16"
        >
            <circle cx="8" cy="8" pathLength="100" r="7.1" strokeWidth="1.8" />
            <path
                className="task-activity-mark__sector"
                d="M8 8V3a5 5 0 0 1 5 5Z"
                fill="currentColor"
                stroke="none"
            />
            <path
                className="task-activity-mark__cross"
                d="m5.9 5.9 4.2 4.2m0-4.2-4.2 4.2"
                strokeLinecap="round"
                strokeWidth="1.55"
            />
        </svg>
    );
}
