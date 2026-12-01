import type { Task, TaskActivity } from '@haus/api';
import type { ClaimStatus } from '../claims/claim-presentation.ts';
import { taskActivityLabel } from './task-activity.tsx';
import { TaskStatusDisc } from './task-status-disc.tsx';

export function TaskActivityGlyph({ task }: { task: Pick<Task, 'activity'> }) {
    return (
        <span aria-label={taskActivityLabel(task)} className="flex" role="img">
            <TaskStatusDisc
                className={activityTints[task.activity]}
                status={activityDiscs[task.activity]}
            />
        </span>
    );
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
