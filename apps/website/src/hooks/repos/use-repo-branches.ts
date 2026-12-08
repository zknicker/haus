import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useRepoBranches(serverId: string, repository: string | null) {
    return hausTrpc.repo.branches.useQuery(
        { repository: repository ?? '', serverId },
        { ...queryPolicy.syncedSnapshot, enabled: repository !== null, retry: false }
    );
}
