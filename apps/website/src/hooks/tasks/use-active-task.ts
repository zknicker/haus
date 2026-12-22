import type { Task } from '@haus/api';
import * as React from 'react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useActiveTasks(serverId: string) {
    return hausTrpc.task.listActive.useQuery({ serverId }, queryPolicy.syncedSnapshot);
}

export function useActiveTask(serverId: string, taskId: string) {
    const select = React.useCallback(
        (tasks: Task[]) => tasks.find((task) => task.id === taskId),
        [taskId]
    );
    return hausTrpc.task.listActive.useQuery(
        { serverId },
        { ...queryPolicy.syncedSnapshot, select }
    ).data;
}
