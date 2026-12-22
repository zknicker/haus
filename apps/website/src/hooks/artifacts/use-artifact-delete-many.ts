import { toast } from '@heroui/react';
import { useQueryClient } from '@tanstack/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { useInstantWrite } from '../../lib/instant-write.ts';
import { showSaveError } from '../../lib/saving-toast.ts';
import { artifactsRemovedShown } from './artifact-shown.ts';
import { driveSnapshot } from './drive-snapshot.ts';

export function useArtifactDeleteMany(serverId: string) {
    const { client } = hausTrpc.useUtils();
    const queryClient = useQueryClient();
    const { write } = useInstantWrite(showSaveError);
    return async (artifactIds: readonly string[]) => {
        const snapshot = driveSnapshot(queryClient, serverId);
        const outcome = await write({
            field: `delete:${crypto.randomUUID()}`,
            record: `drive:${serverId}`,
            send: () =>
                client.artifact.deleteMany.mutate({ artifact_ids: [...artifactIds], serverId }),
            saved: ({ deleted, missing }) =>
                artifactsRemovedShown(serverId, [...deleted, ...missing], snapshot),
            shows: artifactsRemovedShown(serverId, artifactIds, snapshot),
        });
        if (outcome.saved && outcome.answer.forbidden.length > 0) {
            toast.warning(`${outcome.answer.forbidden.length} could not be deleted`, {
                description: 'Only their creator or an Owner or Admin can delete them.',
            });
        }
    };
}
