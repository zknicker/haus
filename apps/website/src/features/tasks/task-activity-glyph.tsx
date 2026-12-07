import type { Task, TaskActivity } from '@haus/api';
import type { ClaimStatus } from '../claims/claim-presentation.ts';
import { taskActivityLabel } from './task-activity.tsx';
import { TaskStatusDisc } from './task-status-disc.tsx';

export function TaskActivityGlyph({ task }: { task: Pick<Task, 'activity'> }) {
    return (
        <span aria-label={taskActivityLabel(task)} className="flex" role="img">
            <TaskActivityDisc activity={task.activity} />
        </span>
    );
}

export function TaskActivityDisc({ activity }: { activity: TaskActivity }) {
    return <TaskStatusDisc className={activityTints[activity]} status={activityDiscs[activity]} />;
}

const activityDiscs: Record<TaskActivity, ClaimStatus> = {
    failed: 'closed',
    idle: 'done',
    waiting: 'todo',
    working: 'in_progress',
};

const activityTints: Partial<Record<TaskActivity, string>> = {
    failed: 'text-danger',
    working: 'text-accent',
};
