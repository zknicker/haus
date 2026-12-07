import type { Task } from '@haus/api';
import type { TaskListFilters } from '../../hooks/tasks/use-task-list.ts';

export const taskViews = [
    { id: 'mine', label: 'My tasks' },
    { id: 'all', label: 'All tasks' },
    { id: 'archived', label: 'Archived' },
] as const;

export type TaskView = (typeof taskViews)[number]['id'];

export function readTaskView(params: URLSearchParams): TaskView {
    const view = params.get('view');
    return taskViews.some((entry) => entry.id === view) ? (view as TaskView) : 'mine';
}

export function taskListFilters(view: TaskView): TaskListFilters {
    return view === 'archived' ? { archived: true } : {};
}

export const taskStatusFilters = [
    { label: 'Needs you', value: 'needs-you' },
    { label: 'Working', value: 'working' },
    { label: 'Waiting', value: 'waiting' },
    { label: 'Idle', value: 'idle' },
    { label: 'Failed', value: 'failed' },
] as const;

export interface TaskFilters {
    captain: null | string;
    machine: null | string;
    model: null | string;
    status: null | string;
}

export function readTaskFilters(params: URLSearchParams) {
    return {
        captain: params.get('captain'),
        machine: params.get('machine'),
        model: params.get('model'),
        status: params.get('status'),
    } satisfies TaskFilters;
}

export function filterTasks(tasks: readonly Task[], filters: TaskFilters) {
    return tasks.filter(
        (task) =>
            (filters.captain === null || task.captainId === filters.captain) &&
            (filters.machine === null || task.computerId === filters.machine) &&
            (filters.model === null || task.model === filters.model) &&
            (filters.status === null || taskStatus(task) === filters.status)
    );
}

function taskStatus(task: Pick<Task, 'activity' | 'needsYou'>) {
    return task.needsYou ? 'needs-you' : task.activity;
}

export function tasksForView(tasks: readonly Task[], view: TaskView) {
    return orderTasksForPage(view === 'mine' ? tasks.filter((task) => task.followed) : tasks);
}

export const taskGroupOrder = ['working', 'needs-you', 'waiting', 'idle', 'failed'] as const;

export type TaskGroupId = (typeof taskGroupOrder)[number] | 'archived';

export const taskGroupLabels: Record<TaskGroupId, string> = {
    archived: 'Archived',
    failed: 'Failed',
    idle: 'Idle',
    'needs-you': 'Needs you',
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
    return taskGroupOrder
        .map((id) => {
            const group: TaskGroup = { id, tasks: tasks.filter((task) => taskStatus(task) === id) };
            return group;
        })
        .filter((group) => group.tasks.length > 0);
}

export function taskListCode(
    task: Pick<Task, 'id' | 'shortId'>,
    issueCodes: ReadonlyMap<string, readonly string[]>
) {
    const [first, ...more] = issueCodes.get(task.id) ?? [];
    const code = { all: first ? [first, ...more] : [], label: first ?? task.shortId, more };
    return code;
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
