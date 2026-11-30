import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

/** The installations bound to the Server's GitHub connection; none to read without one. */
export function useGithubInstallations(serverId: string, connectionId: string | null) {
    return hausTrpc.github.installations.useQuery(
        { connectionId: connectionId ?? '', serverId },
        { ...queryPolicy.syncedSnapshot, enabled: connectionId !== null }
    );
}
