import { hausTrpc } from '../../lib/haus-server.tsx';
import { savedOrThrow, useInstantWrite } from '../../lib/instant-write.ts';
import { artifactsRemovedShown } from './artifact-shown.ts';

export function useArtifactDelete(serverId: string) {
    const { client } = hausTrpc.useUtils();
    const { error, reset, write } = useInstantWrite('inline');
    return {
        error: error?.message ?? null,
        remove: (artifactId: string) =>
            savedOrThrow(
                write({
                    field: `delete:${artifactId}`,
                    record: `drive:${serverId}`,
                    send: () =>
                        client.artifact.delete.mutate({ artifact_id: artifactId, serverId }),
                    shows: artifactsRemovedShown(serverId, [artifactId]),
                })
            ),
        reset,
    };
}
