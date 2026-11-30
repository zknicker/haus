import { hausTrpc } from '../../lib/haus-server.tsx';

export function useRepoAdd(serverId: string) {
    const utils = hausTrpc.useUtils();
    return hausTrpc.repo.add.useMutation({
        onSuccess: () => {
            void utils.repo.list.invalidate({ serverId });
        },
    });
}
