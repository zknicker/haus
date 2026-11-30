import { keepPreviousData } from '@tanstack/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useRepoReachable(serverId: string, query: string, enabled: boolean) {
    const trimmed = query.trim();
    return hausTrpc.repo.reachable.useQuery(
        { query: trimmed.length > 0 ? trimmed : undefined, serverId },
        { ...queryPolicy.syncedSnapshot, enabled, placeholderData: keepPreviousData, retry: false }
    );
}
