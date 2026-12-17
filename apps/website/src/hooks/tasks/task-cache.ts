import type { Task, TaskDetail } from '@haus/api';
import type { QueryClient } from '@tanstack/react-query';
import { getQueryKey } from '@trpc/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';

export function taskDetailKeys(
    queryClient: QueryClient,
    serverId: string,
    matches: (detail: TaskDetail) => boolean
) {
    return detailQueries(queryClient, serverId)
        .filter((query) => {
            const detail = query.state.data as TaskDetail | undefined;
            return detail !== undefined && matches(detail);
        })
        .map((query) => query.queryKey);
}

export function writeTaskResult(queryClient: QueryClient, task: Task) {
    for (const query of listQueries(queryClient, task.serverId)) {
        const list = query.state.data as Task[] | undefined;
        if (list?.some((item) => item.id === task.id && item.version <= task.version)) {
            queryClient.setQueryData<Task[]>(
                query.queryKey,
                list.map((item) => (item.id === task.id ? { ...item, ...task } : item))
            );
        }
    }
    for (const query of detailQueries(queryClient, task.serverId)) {
        const detail = query.state.data as TaskDetail | undefined;
        if (detail?.id === task.id && detail.version <= task.version) {
            queryClient.setQueryData<TaskDetail>(query.queryKey, withTask(detail, task));
        }
    }
}

export function writeTaskFollow(
    queryClient: QueryClient,
    { followed, serverId, taskId }: { followed: boolean; serverId: string; taskId: string }
) {
    for (const query of listQueries(queryClient, serverId)) {
        const list = query.state.data as Task[] | undefined;
        if (list?.some((item) => item.id === taskId)) {
            queryClient.setQueryData<Task[]>(
                query.queryKey,
                list.map((item) => (item.id === taskId ? { ...item, followed } : item))
            );
        }
    }
    for (const queryKey of taskDetailKeys(queryClient, serverId, (task) => task.id === taskId)) {
        queryClient.setQueryData<TaskDetail>(queryKey, (detail) =>
            detail ? { ...detail, followed } : detail
        );
    }
}

function withTask(detail: TaskDetail, task: Task) {
    return (
        task.description === detail.description
            ? { ...detail, ...task }
            : { ...detail, ...task, descriptionContent: task.description }
    ) satisfies TaskDetail;
}

function listQueries(queryClient: QueryClient, serverId: string) {
    const cache = queryClient.getQueryCache();
    return [
        ...cache.findAll({ queryKey: getQueryKey(hausTrpc.task.list, { serverId }) }),
        ...cache.findAll({ queryKey: getQueryKey(hausTrpc.task.listActive, { serverId }) }),
    ];
}

function detailQueries(queryClient: QueryClient, serverId: string) {
    return queryClient
        .getQueryCache()
        .findAll({ queryKey: getQueryKey(hausTrpc.task.get, { serverId }) });
}
