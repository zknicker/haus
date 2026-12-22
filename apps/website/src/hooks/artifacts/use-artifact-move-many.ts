import { artifactPathBasename } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { savedOrThrow, useInstantWrite } from '../../lib/instant-write.ts';
import { artifactsMovedShown } from './artifact-shown.ts';
import { artifactMoveMessage } from './use-artifact-move.ts';

export type ArtifactMoveItem =
    | { kind: 'file'; path: string; revisionId: string }
    | { kind: 'folder'; path: string };

export function useArtifactMoveMany(serverId: string) {
    const { client } = hausTrpc.useUtils();
    const { error, reset, write } = useInstantWrite('inline');
    return {
        error: error ? artifactMoveMessage(error) : null,
        moveMany: (items: readonly ArtifactMoveItem[], toFolder: string) =>
            savedOrThrow(
                write({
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
                    saved: (answer) => artifactsMovedShown(serverId, answer.items),
                    shows: artifactsMovedShown(
                        serverId,
                        items.map(({ path }) => ({ from: path, to: pathIn(toFolder, path) }))
                    ),
                })
            ),
        reset,
    };
}

function pathIn(folder: string, path: string) {
    const name = artifactPathBasename(path);
    return folder ? `${folder}/${name}` : name;
}
