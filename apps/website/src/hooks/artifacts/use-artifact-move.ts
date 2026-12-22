import { artifactErrorDataSchema } from '@haus/api';
import { toast } from '@heroui/react';
import { useQueryClient } from '@tanstack/react-query';
import { carryDriveTreeFolders } from '../../features/artifacts/use-drive-tree-expansion.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { savedOrThrow, useInstantWrite } from '../../lib/instant-write.ts';
import { artifactsMovedShown } from './artifact-shown.ts';
import { driveSnapshot, seedMovedFolders } from './drive-snapshot.ts';

const moveMessages: Partial<Record<string, string>> = {
    PATH_CONFLICT: 'That name collides with a file or folder in the way.',
    PATH_TAKEN: 'Something with that name is already here.',
    REVISION_CONFLICT: 'A file changed in the meantime. Try again.',
};

export function artifactMoveMessage(error: unknown) {
    const data = (error as { data?: { artifact?: unknown } } | null)?.data;
    const code = artifactErrorDataSchema.safeParse(data?.artifact);
    return (
        (code.success ? moveMessages[code.data.code] : undefined) ??
        (error instanceof Error ? error.message : 'The move failed.')
    );
}

export function useArtifactMove(serverId: string) {
    const { client } = hausTrpc.useUtils();
    const queryClient = useQueryClient();
    const { write } = useInstantWrite(showRenameError);
    return (input: { base_revision_id?: string; from: string; to: string }) => {
        const snapshot = driveSnapshot(queryClient, serverId);
        const settleSeeds = seedMovedFolders(queryClient, serverId, [input]);
        const settleTree = carryDriveTreeFolders([input]);
        const outcome = write({
            field: `move:${crypto.randomUUID()}`,
            record: `drive:${serverId}`,
            send: () => client.artifact.move.mutate({ ...input, serverId }),
            saved: (answer) => artifactsMovedShown(serverId, [answer], snapshot),
            shows: artifactsMovedShown(serverId, [input], snapshot),
        });
        void outcome.then(settleSeeds);
        void outcome.then(settleTree);
        return savedOrThrow(outcome);
    };
}

function showRenameError(error: Error) {
    toast.danger('Could not rename', { description: artifactMoveMessage(error) });
}
