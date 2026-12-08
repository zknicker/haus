import { hausTrpc } from '../../lib/haus-server.tsx';

export function useCreateServerChannel() {
    const utils = hausTrpc.useUtils();

    return hausTrpc.project.create.useMutation({
        onSuccess: ({ chat }) => {
            void utils.chat.list.invalidate({ serverId: chat.serverId });
        },
    });
}
