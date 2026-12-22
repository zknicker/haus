import { useQueryClient } from '@tanstack/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { useInstantWrite } from '../../lib/instant-write.ts';
import { showSaveError } from '../../lib/saving-toast.ts';
import { artifactsRemovedShown } from './artifact-shown.ts';
import { driveSnapshot } from './drive-snapshot.ts';

export function useArtifactDelete(serverId: string) {
    const { client } = hausTrpc.useUtils();
    const queryClient = useQueryClient();
    const { write } = useInstantWrite(showSaveError);
    return (artifactId: string) =>
        void write({
            field: `delete:${artifactId}`,
            record: `drive:${serverId}`,
            send: () => client.artifact.delete.mutate({ artifact_id: artifactId, serverId }),
            shows: artifactsRemovedShown(
                serverId,
                [artifactId],
                driveSnapshot(queryClient, serverId)
            ),
        });
}
