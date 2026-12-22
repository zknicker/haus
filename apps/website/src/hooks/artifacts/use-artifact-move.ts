import { artifactErrorDataSchema } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { savedOrThrow, useInstantWrite } from '../../lib/instant-write.ts';
import { artifactsMovedShown } from './artifact-shown.ts';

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
    const { error, reset, write } = useInstantWrite('inline');
    return {
        error: error ? artifactMoveMessage(error) : null,
        move: (input: { base_revision_id?: string; from: string; to: string }) =>
            savedOrThrow(
                write({
                    field: `move:${crypto.randomUUID()}`,
                    record: `drive:${serverId}`,
                    send: () => client.artifact.move.mutate({ ...input, serverId }),
                    saved: (answer) => artifactsMovedShown(serverId, [answer]),
                    shows: artifactsMovedShown(serverId, [input]),
                })
            ),
        reset,
    };
}
