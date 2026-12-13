import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useGithubInstallCandidates(
    serverId: string,
    connectionId: string,
    enabled: boolean
) {
    return hausTrpc.github.installCandidates.useQuery(
        { connectionId, serverId },
        { ...queryPolicy.syncedSnapshot, enabled, retry: false }
    );
}
