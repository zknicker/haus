import type { Task } from '@haus/api';
import { useComputers } from '../../hooks/servers/use-computers.ts';
import { useTask } from '../../hooks/tasks/use-task.ts';
import { computerLabel } from '../computers/presentation.ts';
import {
    ReferencePreviewHeader,
    ReferencePreviewText,
} from '../mentions/reference-preview-header.tsx';
import { TaskActivityGlyph } from '../tasks/task-activity-glyph.tsx';
import { taskActivityLabel } from '../tasks/task-activity.tsx';
import { TaskStateDisc } from '../tasks/task-state-disc.tsx';
import { useModelLabels } from '../tasks/use-task-facts.ts';

export function CrewTaskHoverCardContent({
    serverId,
    shortId,
}: {
    serverId: string;
    shortId: string;
}) {
    const task = useTask(serverId, { shortId }).data;
    const computers = useComputers(serverId).data;
    const models = useModelLabels(serverId);
    if (!task) {
        return null;
    }
    const computer = computers?.find((candidate) => candidate.id === task.computerId);
    return (
        <CrewTaskHoverCardView
            machine={computer ? computerLabel(computer) : null}
            model={task.model ? (models.get(task.model) ?? task.model) : null}
            task={task}
        />
    );
}

export function CrewTaskHoverCardView({
    machine,
    model,
    task,
}: {
    machine: string | null;
    model: string | null;
    task: Pick<Task, 'activity' | 'archivedAt' | 'needsYou' | 'title'>;
}) {
    const facts = [machine, model].filter((fact) => fact !== null);
    return (
        <ReferencePreviewHeader
            mark={
                task.archivedAt ? (
                    <TaskStateDisc state="archived" />
                ) : (
                    <TaskActivityGlyph task={task} />
                )
            }
            meta={task.archivedAt ? 'Archived' : taskActivityLabel(task)}
            title={task.title}
        >
            {facts.length > 0 ? (
                <ReferencePreviewText>{facts.join(' · ')}</ReferencePreviewText>
            ) : null}
        </ReferencePreviewHeader>
    );
}
