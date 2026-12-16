import type { TaskDetail } from '@haus/api';
import { Button } from '@heroui/react';
import { Archive02Icon, ArrowTurnBackwardIcon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../../components/ui/icon.tsx';
import { useCompleteTask } from '../../../hooks/tasks/use-complete-task.ts';
import { useSetTaskArchived } from '../../../hooks/tasks/use-set-task-archived.ts';

export function TaskArchiveAction({
    task,
}: {
    task: Pick<TaskDetail, 'activity' | 'archivedAt' | 'id' | 'serverId' | 'version'>;
}) {
    const complete = useCompleteTask(task);
    const archive = useSetTaskArchived();
    const archived = task.archivedAt !== null;
    return (
        <div className="flex flex-wrap gap-2 px-2">
            {!archived && task.activity === 'idle' && complete ? (
                <Button
                    size="sm"
                    variant="secondary"
                    isPending={complete.pending}
                    onPress={complete.submit}
                >
                    {complete.label}
                </Button>
            ) : null}
            <Button
                isPending={archive.isPending}
                onPress={() => archive.set(task, !archived)}
                size="sm"
                variant="secondary"
            >
                <Icon
                    aria-hidden="true"
                    icon={archived ? ArrowTurnBackwardIcon : Archive02Icon}
                    size={16}
                />
                {archived ? 'Restore' : 'Archive'}
            </Button>
        </div>
    );
}
