import { hausTrpc } from '../../lib/haus-server.tsx';
import { refreshAgent } from './agent-refresh.ts';

export function useAgentProactiveWork(serverId: string, agentId: string) {
    const utils = hausTrpc.useUtils();
    const mutation = hausTrpc.agent.setProactiveWork.useMutation({
        onSuccess: () => refreshAgent(utils, serverId, agentId),
    });

    return {
        ...mutation,
        setProactiveWork: (proactiveWork: boolean) =>
            mutation.mutate({ agentId, proactiveWork, serverId }),
    };
}
