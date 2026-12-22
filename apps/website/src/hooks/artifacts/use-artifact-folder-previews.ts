import type { ArtifactFolderEntry } from '@haus/api';
import * as React from 'react';
import { artifactFolderPreviews } from '../../features/artifacts/drive-folders.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';
import type { ArtifactLibraryFilters } from './use-artifact-library.ts';

const previewReadLimit = 200;

type PreviewFilters = Pick<ArtifactLibraryFilters, 'creator' | 'folder' | 'kind'>;

export function artifactFolderPreviewsInput(serverId: string, filters: PreviewFilters) {
    return {
        ...(filters.creator ? { creator: filters.creator } : {}),
        kind: filters.kind,
        limit: previewReadLimit,
        prefix: filters.folder,
        recursive: true,
        serverId,
    };
}

export function useArtifactFolderPreviews(
    serverId: string,
    filters: PreviewFilters,
    folders: readonly Pick<ArtifactFolderEntry, 'path'>[]
) {
    const read = hausTrpc.artifact.list.useQuery(artifactFolderPreviewsInput(serverId, filters), {
        ...queryPolicy.syncedSnapshot,
        enabled: folders.length > 0,
    });
    const artifacts = read.data?.artifacts;
    return React.useMemo(
        () => artifactFolderPreviews(folders, artifacts ?? []),
        [folders, artifacts]
    );
}
