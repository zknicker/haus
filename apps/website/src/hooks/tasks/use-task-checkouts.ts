import type { Task } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useTaskCheckouts({ id: taskId, serverId }: Pick<Task, 'id' | 'serverId'>) {
    return hausTrpc.taskCheckout.list.useQuery({ serverId, taskId }, queryPolicy.syncedSnapshot)
        .data?.checkouts;
}
