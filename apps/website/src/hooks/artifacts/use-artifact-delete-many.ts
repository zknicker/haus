import { hausTrpc } from '../../lib/haus-server.tsx';
import { useInstantWrite } from '../../lib/instant-write.ts';
import { artifactsRemovedShown } from './artifact-shown.ts';

export function useArtifactDeleteMany(serverId: string) {
    const { client } = hausTrpc.useUtils();
    const { error, reset, write } = useInstantWrite('inline');
    return {
        error: error?.message ?? null,
        removeMany: (artifactIds: readonly string[]) =>
            write({
                field: `delete:${crypto.randomUUID()}`,
                record: `drive:${serverId}`,
                send: () =>
                    client.artifact.deleteMany.mutate({ artifact_ids: [...artifactIds], serverId }),
                saved: ({ deleted, missing }) =>
                    artifactsRemovedShown(serverId, [...deleted, ...missing]),
                shows: artifactsRemovedShown(serverId, artifactIds),
            }),
        reset,
    };
}
