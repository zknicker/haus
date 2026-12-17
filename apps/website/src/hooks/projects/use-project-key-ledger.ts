import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useProjectKeyLedger(serverId: string) {
    return hausTrpc.taskKey.list.useQuery(
        { serverId },
        { ...queryPolicy.syncedSnapshot, refetchOnMount: 'always' }
    );
}
