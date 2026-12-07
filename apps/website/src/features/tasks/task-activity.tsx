import type { Task, TaskActivity } from '@haus/api';
import { Chip } from '@heroui/react';

const activityLabels: Record<TaskActivity, string> = {
    failed: 'Failed',
    idle: 'Idle',
    waiting: 'Waiting',
    working: 'Working',
};

const activityColors: Record<TaskActivity, 'accent' | 'danger' | 'default'> = {
    failed: 'danger',
    idle: 'default',
    waiting: 'default',
    working: 'accent',
};

export function taskActivityLabel(task: Pick<Task, 'activity'>) {
    return activityLabels[task.activity];
}

export function TaskActivityChip({ task }: { task: Pick<Task, 'activity'> }) {
    return (
        <Chip color={activityColors[task.activity]} size="sm" variant="soft">
            <Chip.Label>{activityLabels[task.activity]}</Chip.Label>
        </Chip>
    );
}
