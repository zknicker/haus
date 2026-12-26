import type { Task } from '@haus/api';
import type { TaskListFilters } from '../../hooks/tasks/use-task-list.ts';
import { taskProgress } from './task-progress.ts';

export const taskViews = [
    { id: 'all', label: 'Active tasks' },
    { id: 'mine', label: 'Following' },
    { id: 'archived', label: 'Archived tasks' },
] as const;

export type TaskView = (typeof taskViews)[number]['id'];

export function readTaskView(params: URLSearchParams) {
    const view = params.get('view');
    return (
        taskViews.some((entry) => entry.id === view) ? (view as TaskView) : 'all'
    ) satisfies TaskView;
}

export function taskListFilters(view: TaskView) {
    return (view === 'archived' ? { archived: true } : {}) satisfies TaskListFilters;
}

export const taskStatusFilters = [
    { label: 'Working', value: 'working' },
    { label: 'Waiting', value: 'waiting' },
    { label: 'Idle', value: 'idle' },
    { label: 'Failed', value: 'failed' },
] as const;

export interface TaskFilters {
    captain: null | string;
    machine: null | string;
    model: null | string;
    project: null | string;
    status: null | string;
}

export function readTaskFilters(params: URLSearchParams) {
    return {
        captain: params.get('captain'),
        machine: params.get('machine'),
        model: params.get('model'),
        project: params.get('project'),
        status: params.get('status'),
    } satisfies TaskFilters;
}

export function filterTasks(tasks: readonly Task[], filters: TaskFilters) {
    return tasks.filter(
        (task) =>
            (filters.captain === null || task.captainId === filters.captain) &&
            (filters.machine === null || task.computerId === filters.machine) &&
            (filters.model === null || task.model === filters.model) &&
            (filters.project === null || task.projectId === filters.project) &&
            (filters.status === null || taskStatus(task) === filters.status)
    );
}

function taskStatus(task: Pick<Task, 'activity'>) {
    return task.activity;
}

export function tasksForView(tasks: readonly Task[], view: TaskView) {
    return orderTasksForPage(
        tasks.filter(
            (task) =>
                (task.archivedAt !== null) === (view === 'archived') &&
                (view !== 'mine' || task.followed)
        )
    );
}

export const taskGroupOrder = ['attention', 'ready', 'working', 'waiting', 'idle'] as const;

export type TaskGroupId = (typeof taskGroupOrder)[number] | 'archived';

export const taskGroupLabels: Record<TaskGroupId, string> = {
    archived: 'Archived',
    attention: 'Needs attention',
    idle: 'Idle',
    ready: 'Ready to review',
    waiting: 'Waiting',
    working: 'Working',
};

export interface TaskGroup {
    id: TaskGroupId;
    tasks: readonly Task[];
}

export function groupTasks(tasks: readonly Task[], view: TaskView) {
    if (view === 'archived') {
        const archived: TaskGroup[] = tasks.length > 0 ? [{ id: 'archived', tasks }] : [];
        return archived;
    }
    const grouped = new Map<TaskGroupId, Task[]>();
    for (const task of tasks) {
        const { group } = taskProgress(task);
        const entries = grouped.get(group) ?? [];
        entries.push(task);
        grouped.set(group, entries);
    }
    return taskGroupOrder
        .map((id) => {
            const group: TaskGroup = { id, tasks: grouped.get(id) ?? [] };
            return group;
        })
        .filter((group) => group.tasks.length > 0);
}

export function taskListCode(
    task: Pick<Task, 'id'>,
    issueCodes: ReadonlyMap<string, readonly string[]>
) {
    const [first, ...more] = issueCodes.get(task.id) ?? [];
    return first ? { label: first, more } : null;
}

export function spansMachines(tasks: readonly Pick<Task, 'computerId'>[]) {
    return new Set(tasks.flatMap((task) => task.computerId ?? [])).size > 1;
}

export function orderTasksForPage(tasks: readonly Task[]) {
    return [...tasks].sort(
        (a, b) =>
            Date.parse(b.archivedAt ?? b.createdAt) - Date.parse(a.archivedAt ?? a.createdAt) ||
            a.shortId.localeCompare(b.shortId)
    );
}

export function taskAge(task: Pick<Task, 'createdAt'>, now: number) {
    const minutes = Math.max(0, Math.floor((now - Date.parse(task.createdAt)) / 60_000));
    if (minutes < 1) {
        return 'now';
    }
    if (minutes < 60) {
        return `${minutes}m`;
    }
    const hours = Math.floor(minutes / 60);
    if (hours < 24) {
        return `${hours}h`;
    }
    const days = Math.floor(hours / 24);
    if (days < 7) {
        return `${days}d`;
    }
    if (days < 30) {
        return `${Math.floor(days / 7)}w`;
    }
    return days < 365 ? `${Math.floor(days / 30)}mo` : `${Math.floor(days / 365)}y`;
}
