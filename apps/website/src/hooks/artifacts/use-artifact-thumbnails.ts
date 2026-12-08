import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

const unbatched = { context: { skipBatch: true } };

export interface ArtifactThumbnailTarget {
    artifactId: string;
    revisionId: string;
}

export function useArtifactThumbnailUrls(
    serverId: string,
    targets: readonly ArtifactThumbnailTarget[]
): (string | undefined)[] {
    const queries = hausTrpc.useQueries((t) =>
        targets.map((target) =>
            t.artifact.thumbnail(
                { artifact_id: target.artifactId, revision_id: target.revisionId, serverId },
                { ...queryPolicy.syncedSnapshot, staleTime: 60_000, trpc: unbatched }
            )
        )
    );
    return queries.map((query) =>
        query.data?.status === 'ready' ? query.data.thumbnail_url : undefined
    );
}

export function useArtifactThumbnailUrl(
    serverId: string,
    target: ArtifactThumbnailTarget,
    options: { enabled: boolean }
): string | undefined {
    const query = hausTrpc.artifact.thumbnail.useQuery(
        { artifact_id: target.artifactId, revision_id: target.revisionId, serverId },
        {
            ...queryPolicy.syncedSnapshot,
            enabled: options.enabled,
            staleTime: 60_000,
            trpc: unbatched,
        }
    );
    return query.data?.status === 'ready' ? query.data.thumbnail_url : undefined;
}
