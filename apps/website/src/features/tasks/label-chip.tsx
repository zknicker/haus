import type { TaskLabel } from '@haus/api';
import { Chip } from '@heroui/react';
import { cn } from '../../lib/utils.ts';
import { taskLabelChipClass, taskLabelDotClass } from './label-colors.ts';

type TaskLabelColor = TaskLabel['color'];

export function LabelChip({ color, name }: { color: TaskLabelColor; name: string }) {
    return (
        <Chip className={taskLabelChipClass[color]} size="sm" variant="soft">
            <LabelDot color={color} />
            <Chip.Label className="max-w-40 truncate">{name}</Chip.Label>
        </Chip>
    );
}

export function LabelDot({ className, color }: { className?: string; color: TaskLabelColor }) {
    return (
        <span
            className={cn('size-2.5 shrink-0 rounded-full', taskLabelDotClass[color], className)}
        />
    );
}
