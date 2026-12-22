import type { PullRequestKeyInput } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';
import { mergeabilityRecheckInterval } from './mergeability-recheck.ts';

export function usePullRequest(key: PullRequestKeyInput) {
    const { data, error, isFetching, refetch } = hausTrpc.pullRequest.get.useQuery(key, {
        ...queryPolicy.syncedSnapshot,
        refetchInterval: mergeabilityRecheckInterval,
    });
    return { data, error, isFetching, refetch };
}

export function useKnownPullRequest(key: PullRequestKeyInput | null) {
    return hausTrpc.pullRequest.get.useQuery(
        key ?? { number: 1, repository: 'none/none', serverId: 'none' },
        { ...queryPolicy.syncedSnapshot, enabled: false }
    ).data;
}
