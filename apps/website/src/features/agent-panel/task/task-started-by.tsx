import type { TaskDetail } from '@haus/api';
import { EntityAvatar } from '../../../components/ui/entity-avatar.tsx';
import { useTaskOrigin } from '../../tasks/origin/use-task-origin.ts';
import { useTaskActor } from '../../tasks/use-task-people.ts';

export interface TaskStartedBy {
    open: (() => void) | null;
    person: { avatarUrl: string | null; name: string };
    place: string | null;
}

export function useTaskStartedBy(serverId: string, task: Pick<TaskDetail, 'createdBy' | 'origin'>) {
    const origin = useTaskOrigin(task.origin);
    const creator = useTaskActor(serverId, task.origin ? null : task.createdBy);
    if (origin) {
        return {
            open: origin.open,
            person: origin.author,
            place: origin.place,
        } satisfies TaskStartedBy;
    }
    if (creator) {
        return {
            open: null,
            person: { avatarUrl: creator.avatarUrl, name: creator.label },
            place: null,
        } satisfies TaskStartedBy;
    }
    return null;
}

export function TaskStartedByValue({ startedBy }: { startedBy: TaskStartedBy }) {
    const { person, place } = startedBy;
    return (
        <span className="flex min-w-0 items-center gap-1.5">
            <EntityAvatar name={person.name} size={16} src={person.avatarUrl} />
            <span className="min-w-0 truncate">
                {person.name}
                {place ? <span className="text-muted"> · {place}</span> : null}
            </span>
        </span>
    );
}
