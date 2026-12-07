import type { Task } from '@haus/api';
import type { ClaimStatus } from '../claims/claim-presentation.ts';
import { type TaskActivityView, taskActivityLabel, taskActivityView } from './task-activity.tsx';
import { TaskStatusDisc } from './task-status-disc.tsx';

export function TaskActivityGlyph({ task }: { task: Pick<Task, 'activity' | 'needsYou'> }) {
    const view = taskActivityView(task);
    return (
        <span aria-label={taskActivityLabel(task)} className="flex" role="img">
            <TaskActivityDisc view={view} />
        </span>
    );
}

export function TaskActivityDisc({ view }: { view: TaskActivityView }) {
    return <TaskStatusDisc className={activityTints[view]} status={activityDiscs[view]} />;
}

const activityDiscs: Record<TaskActivityView, ClaimStatus> = {
    failed: 'closed',
    idle: 'done',
    'needs-you': 'in_review',
    waiting: 'todo',
    working: 'in_progress',
};

const activityTints: Partial<Record<TaskActivityView, string>> = {
    failed: 'text-danger',
    'needs-you': 'text-warning',
    working: 'text-accent',
};
