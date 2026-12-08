import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useGithubInstallations(serverId: string, connectionId: string | null) {
    return hausTrpc.github.installations.useQuery(
        { connectionId: connectionId ?? '', serverId },
        { ...queryPolicy.syncedSnapshot, enabled: connectionId !== null }
    );
}
