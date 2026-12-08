import { hausTrpc } from '../../lib/haus-server.tsx';

export function useCreateServer() {
    const utils = hausTrpc.useUtils();

    return hausTrpc.server.create.useMutation({
        onSuccess: () => utils.server.list.invalidate(),
    });
}
