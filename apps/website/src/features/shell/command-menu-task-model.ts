import type { TaskListItem } from '@haus/api';

type MenuTask = Pick<
    TaskListItem,
    'archivedAt' | 'createdAt' | 'followed' | 'id' | 'lastActivityAt' | 'title'
>;

export const recentTaskLimit = 5;
export const matchingTaskLimit = 8;

export function commandMenuTasks<T extends MenuTask>({
    active,
    archived,
    query,
}: {
    active: readonly T[];
    archived: readonly T[];
    query: string;
}) {
    const words = queryWords(query);
    if (words.length === 0) {
        return { active: ordered(active).slice(0, recentTaskLimit), archived: [] as T[] };
    }
    const matches = (tasks: readonly T[]) =>
        ordered(tasks.filter((task) => titleHasWords(task, words))).slice(0, matchingTaskLimit);
    return {
        active: matches(active.filter((task) => task.archivedAt === null)),
        archived: matches(archived.filter((task) => task.archivedAt !== null)),
    };
}

export function taskMenuTime(task: Pick<MenuTask, 'archivedAt' | 'createdAt' | 'lastActivityAt'>) {
    return task.archivedAt ?? task.lastActivityAt ?? task.createdAt;
}

function ordered<T extends MenuTask>(tasks: readonly T[]) {
    return [...tasks].sort(
        (left, right) =>
            Number(right.followed) - Number(left.followed) ||
            Date.parse(taskMenuTime(right)) - Date.parse(taskMenuTime(left)) ||
            left.id.localeCompare(right.id)
    );
}

function queryWords(query: string) {
    return query.toLowerCase().split(/\s+/u).filter(Boolean);
}

function titleHasWords(task: Pick<MenuTask, 'title'>, words: readonly string[]) {
    const title = task.title.toLowerCase();
    return words.every((word) => title.includes(word));
}
