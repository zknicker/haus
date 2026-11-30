import { hausTrpc } from '../../lib/haus-server.tsx';

/** `repo.add`: `repo.onUpdated` refreshes the lists; this is the ack fallback. */
export function useRepoAdd(serverId: string) {
    const utils = hausTrpc.useUtils();
    return hausTrpc.repo.add.useMutation({
        onSuccess: () => {
            void utils.repo.list.invalidate({ serverId });
        },
    });
}
