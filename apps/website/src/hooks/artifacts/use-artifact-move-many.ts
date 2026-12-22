import { artifactPathBasename } from '@haus/api';
import { toast } from '@heroui/react';
import { useQueryClient } from '@tanstack/react-query';
import { carryDriveTreeFolders } from '../../features/artifacts/use-drive-tree-expansion.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { useInstantWrite } from '../../lib/instant-write.ts';
import { artifactsMovedShown } from './artifact-shown.ts';
import { driveSnapshot, seedMovedFolders } from './drive-snapshot.ts';
import { artifactMoveMessage } from './use-artifact-move.ts';

export type ArtifactMoveItem =
    | { kind: 'file'; path: string; revisionId: string }
    | { kind: 'folder'; path: string };

export function useArtifactMoveMany(serverId: string) {
    const { client } = hausTrpc.useUtils();
    const queryClient = useQueryClient();
    const { write } = useInstantWrite(showMoveError);
    return (items: readonly ArtifactMoveItem[], toFolder: string) => {
        const moves = items.map(({ path }) => ({ from: path, to: pathIn(toFolder, path) }));
        const snapshot = driveSnapshot(queryClient, serverId);
        const settleSeeds = seedMovedFolders(queryClient, serverId, moves);
        const settleTree = carryDriveTreeFolders(moves);
        const outcome = write({
            field: `move:${crypto.randomUUID()}`,
            record: `drive:${serverId}`,
            send: () =>
                client.artifact.moveMany.mutate({
                    items: items.map((item) =>
                        item.kind === 'file'
                            ? { base_revision_id: item.revisionId, path: item.path }
                            : { path: item.path }
                    ),
                    serverId,
                    to_folder: toFolder,
                }),
            saved: (answer) => artifactsMovedShown(serverId, answer.items, snapshot),
            shows: artifactsMovedShown(serverId, moves, snapshot),
        });
        void outcome.then(settleSeeds);
        void outcome.then(settleTree);
    };
}

function showMoveError(error: Error) {
    toast.danger('Could not move these items', { description: artifactMoveMessage(error) });
}

function pathIn(folder: string, path: string) {
    const name = artifactPathBasename(path);
    return folder ? `${folder}/${name}` : name;
}
