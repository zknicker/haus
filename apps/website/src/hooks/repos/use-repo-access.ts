import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useRepoAccess(serverId: string) {
    return hausTrpc.repo.access.useQuery(
        { serverId },
        { ...queryPolicy.syncedSnapshot, retry: false }
    );
}
