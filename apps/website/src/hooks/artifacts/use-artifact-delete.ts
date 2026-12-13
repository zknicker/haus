import { hausTrpc } from '../../lib/haus-server.tsx';

export function useArtifactDelete(serverId: string) {
    const utils = hausTrpc.useUtils();
    const remove = hausTrpc.artifact.delete.useMutation({
        onSuccess: async () => {
            await Promise.all([
                utils.artifact.list.invalidate(),
                utils.artifact.creators.invalidate(),
                utils.artifact.get.invalidate(),
            ]);
        },
    });
    return {
        error: remove.error?.message ?? null,
        isPending: remove.isPending,
        remove: (artifactId: string) => remove.mutateAsync({ artifact_id: artifactId, serverId }),
        reset: remove.reset,
    };
}
