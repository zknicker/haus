import type { Task, TaskDetail } from '@haus/api';
import type { QueryClient } from '@tanstack/react-query';
import { getQueryKey } from '@trpc/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { changeItem, shown } from '../../lib/instant-write.ts';

export type TaskVersion = Pick<Task, 'id' | 'serverId' | 'version'>;

export function taskDetailKeys(
    queryClient: QueryClient,
    serverId: string,
    matches: (detail: TaskDetail) => boolean
) {
    return queryClient
        .getQueryCache()
        .findAll({ queryKey: getQueryKey(hausTrpc.task.get, { serverId }) })
        .filter((query) => {
            const detail = query.state.data as TaskDetail | undefined;
            return detail !== undefined && matches(detail);
        })
        .map((query) => query.queryKey);
}

export function taskShown(
    { id, serverId }: Omit<TaskVersion, 'version'>,
    change: <Shown extends Task>(task: Shown) => Shown
) {
    const isTask = (task: Task) => task.id === id;
    return [
        shown(hausTrpc.task.list, { serverId }, (tasks) => changeItem(tasks, isTask, change)),
        shown(hausTrpc.task.listActive, { serverId }, (tasks) => changeItem(tasks, isTask, change)),
        shown(hausTrpc.task.get, { serverId }, (detail) =>
            isTask(detail) ? withDescription(detail, change(detail)) : detail
        ),
    ];
}

export function taskArchivedShown(task: Omit<TaskVersion, 'version'>, archived: boolean) {
    const archivedAt = archived ? new Date().toISOString() : null;
    return taskShown(task, (current) => ({ ...current, archivedAt }));
}

export function savedTaskShown(saved: Task) {
    return taskShown(saved, (task) =>
        task.version <= saved.version ? { ...task, ...saved } : task
    );
}

export function writeTaskResult(queryClient: QueryClient, task: Task) {
    for (const { change, queryKey } of savedTaskShown(task)) {
        queryClient.setQueriesData({ queryKey }, (data: unknown) =>
            data === undefined ? data : change(data, queryKey)
        );
    }
}

function withDescription(before: TaskDetail, detail: TaskDetail) {
    return detail.description === before.description
        ? detail
        : { ...detail, descriptionContent: detail.description };
}
