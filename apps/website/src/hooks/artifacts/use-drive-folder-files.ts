import { type ArtifactRecord, artifactListPageMax } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function driveFolderFilesInput(serverId: string, folder: string) {
    return { limit: artifactListPageMax, order: 'name', prefix: folder, serverId } as const;
}

export function useDriveFolderFiles(serverId: string, folder: string) {
    const query = hausTrpc.artifact.list.useQuery(
        driveFolderFilesInput(serverId, folder),
        queryPolicy.syncedSnapshot
    );
    const files: ArtifactRecord[] | null = query.data?.artifacts ?? null;
    return { error: query.error, files };
}
