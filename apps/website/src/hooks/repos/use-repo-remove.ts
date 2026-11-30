import { hausTrpc } from '../../lib/haus-server.tsx';

export function useRepoRemove(serverId: string) {
    const utils = hausTrpc.useUtils();
    return hausTrpc.repo.remove.useMutation({
        onSuccess: () => {
            void utils.repo.list.invalidate({ serverId });
        },
    });
}
