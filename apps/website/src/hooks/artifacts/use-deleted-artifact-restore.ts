import type { ArtifactRecord } from '@haus/api';
import { toast } from '@heroui/react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { removeItem, shownPages, useInstantWrite } from '../../lib/instant-write.ts';

export function useDeletedArtifactRestore(serverId: string) {
    const { client } = hausTrpc.useUtils();
    const { write } = useInstantWrite(showRestoreError);
    return async (file: Pick<ArtifactRecord, 'artifact_id' | 'revision_id'>) => {
        const { artifact_id, revision_id } = file;
        const outcome = await write({
            field: `restore:${artifact_id}`,
            record: `drive:${serverId}`,
            send: () => client.artifact.restore.mutate({ artifact_id, revision_id, serverId }),
            shows: [
                shownPages(hausTrpc.artifact.listDeleted, { serverId }, (page) => {
                    const deleted = removeItem(
                        page.deleted,
                        ({ artifact }) => artifact.artifact_id === artifact_id
                    );
                    return deleted === page.deleted ? page : { ...page, deleted };
                }),
            ],
        });
        if (outcome.saved) {
            toast.success(`Restored ${outcome.answer.artifact.filename}`);
        }
    };
}

function showRestoreError(error: Error) {
    toast.danger('Could not restore', { description: error.message });
}
