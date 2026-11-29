import { hausTrpc } from '../../lib/haus-server.tsx';

export function useProjectConnection(serverId: string, projectId: string) {
    const utils = hausTrpc.useUtils();
    const mutation = hausTrpc.project.setConnection.useMutation({
        onSuccess: () => utils.mcp.list.invalidate({ serverId }),
    });

    return {
        ...mutation,
        setConnection: (connectionId: string, enabled: boolean) =>
            mutation.mutate({ connectionId, enabled, projectId, serverId }),
    };
}
