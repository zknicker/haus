import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useArtifactDownload(
    serverId: string,
    artifactId: string,
    revisionId: string,
    options?: { enabled?: boolean }
) {
    return hausTrpc.artifact.download.useQuery(
        { artifact_id: artifactId, revision_id: revisionId, serverId },
        { ...queryPolicy.syncedSnapshot, enabled: options?.enabled !== false, staleTime: 60_000 }
    );
}
