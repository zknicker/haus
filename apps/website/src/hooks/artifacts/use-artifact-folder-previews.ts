import type { ArtifactFolderEntry, ArtifactMetadata } from '@haus/api';
import * as React from 'react';
import { artifactFolderPreviews } from '../../features/artifacts/drive-folders.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';
import type { ArtifactLibraryFilters } from './use-artifact-library.ts';

const previewReadLimit = 200;

export function useArtifactFolderPreviews(
    serverId: string,
    filters: Pick<ArtifactLibraryFilters, 'creator' | 'folder' | 'kind'>,
    folders: readonly Pick<ArtifactFolderEntry, 'path'>[]
): ReadonlyMap<string, ArtifactMetadata[]> {
    const read = hausTrpc.artifact.list.useQuery(
        {
            ...(filters.creator ? { creator: filters.creator } : {}),
            kind: filters.kind,
            limit: previewReadLimit,
            prefix: filters.folder,
            recursive: true,
            serverId,
        },
        { ...queryPolicy.syncedSnapshot, enabled: folders.length > 0 }
    );
    const artifacts = read.data?.artifacts;
    return React.useMemo(
        () => artifactFolderPreviews(folders, artifacts ?? []),
        [folders, artifacts]
    );
}
