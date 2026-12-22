import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

const reachablePolicy = { ...queryPolicy.syncedSnapshot, retry: false } as const;

export function useRepoReachable(serverId: string, owner: string, enabled: boolean) {
    return hausTrpc.repo.reachable.useQuery(
        { owner: owner.toLowerCase(), serverId },
        { ...reachablePolicy, enabled }
    );
}

export function useRepoReachablePrefetch(serverId: string, owner: string) {
    hausTrpc.repo.reachable.usePrefetchQuery(
        { owner: owner.toLowerCase(), serverId },
        reachablePolicy
    );
}
