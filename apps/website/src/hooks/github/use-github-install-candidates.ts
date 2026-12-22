import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useGithubInstallCandidates(serverId: string, connectionId: string | null) {
    return hausTrpc.github.installCandidates.useQuery(
        { connectionId: connectionId ?? '', serverId },
        {
            ...queryPolicy.syncedSnapshot,
            enabled: connectionId !== null,
            refetchOnWindowFocus: 'always',
            retry: false,
        }
    );
}
