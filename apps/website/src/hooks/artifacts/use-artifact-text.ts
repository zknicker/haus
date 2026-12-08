import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useArtifactText(
    serverId: string,
    artifactId: string,
    revisionId: string,
    options?: { enabled?: boolean }
) {
    return hausTrpc.artifact.text.useQuery(
        { artifact_id: artifactId, revision_id: revisionId, serverId },
        {
            ...queryPolicy.syncedSnapshot,
            enabled: options?.enabled !== false,
            staleTime: Number.POSITIVE_INFINITY,
        }
    );
}
