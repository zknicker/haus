import type { AgentColor } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { refreshAgent } from './agent-refresh.ts';

export function useAgentColor(serverId: string, agentId: string) {
    const utils = hausTrpc.useUtils();
    const mutation = hausTrpc.agent.setColor.useMutation({
        onMutate: async ({ color }) => {
            const listInput = { serverId };
            const getInput = { agentId, serverId };
            await Promise.all([
                utils.agent.list.cancel(listInput),
                utils.agent.get.cancel(getInput),
            ]);
            const previous = {
                agent: utils.agent.get.getData(getInput),
                agents: utils.agent.list.getData(listInput),
            };
            utils.agent.list.setData(listInput, (agents) =>
                agents?.map((agent) => (agent.id === agentId ? { ...agent, color } : agent))
            );
            utils.agent.get.setData(getInput, (agent) => (agent ? { ...agent, color } : agent));
            return previous;
        },
        onError: (_error, _input, previous) => {
            utils.agent.list.setData({ serverId }, previous?.agents);
            utils.agent.get.setData({ agentId, serverId }, previous?.agent);
        },
        onSettled: () => refreshAgent(utils, serverId, agentId),
    });

    return {
        ...mutation,
        setColor: (color: AgentColor | null) => mutation.mutateAsync({ agentId, color, serverId }),
    };
}
