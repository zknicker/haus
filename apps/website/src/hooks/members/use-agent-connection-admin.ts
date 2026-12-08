import { hausTrpc } from '../../lib/haus-server.tsx';
import { refreshAgent } from './agent-refresh.ts';

export function useAgentConnectionAdmin(serverId: string, agentId: string) {
    const utils = hausTrpc.useUtils();
    const mutation = hausTrpc.agent.setConnectionAdmin.useMutation({
        onSuccess: () => refreshAgent(utils, serverId, agentId),
    });

    return {
        ...mutation,
        setConnectionAdmin: (connectionAdmin: boolean) =>
            mutation.mutate({ agentId, connectionAdmin, serverId }),
    };
}
