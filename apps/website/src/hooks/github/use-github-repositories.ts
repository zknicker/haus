import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useGithubRepositories(serverId: string, installationId: string | null) {
    return hausTrpc.github.repositories.useQuery(
        { installationId: installationId ?? '', serverId },
        { ...queryPolicy.syncedSnapshot, enabled: installationId !== null, retry: false }
    );
}
