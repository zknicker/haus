import { hausTrpc } from '../../lib/haus-server.tsx';

/** `repo.remove`: `repo.onUpdated` refreshes the lists; this is the ack fallback. */
export function useRepoRemove(serverId: string) {
    const utils = hausTrpc.useUtils();
    return hausTrpc.repo.remove.useMutation({
        onSuccess: () => {
            void utils.repo.list.invalidate({ serverId });
        },
    });
}
