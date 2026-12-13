import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export type TaskAddress = { shortId: string } | { taskId: string };

export function useTask(serverId: string | undefined, address: TaskAddress | undefined) {
    return hausTrpc.task.get.useQuery(
        { ...(address ?? { taskId: '' }), serverId: serverId ?? '' },
        {
            ...queryPolicy.syncedSnapshot,
            enabled: address !== undefined && serverId !== undefined,
        }
    );
}
