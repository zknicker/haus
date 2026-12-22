import type { PullRequestPageResult } from '@haus/api';
import type { QueryClient } from '@tanstack/react-query';
import { getQueryKey } from '@trpc/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';

export function taskPullRequestKeys(
    queryClient: QueryClient,
    { serverId, taskId }: { serverId: string; taskId: string }
) {
    return queryClient
        .getQueryCache()
        .findAll({ queryKey: getQueryKey(hausTrpc.pullRequest.get, { serverId }) })
        .filter(({ state }) => {
            const result = state.data as PullRequestPageResult | undefined;
            return result?.kind === 'page' && result.page.tasks.some((task) => task.id === taskId);
        })
        .map((query) => query.queryKey);
}
