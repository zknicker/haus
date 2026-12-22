import { hausTrpc } from '../../lib/haus-server.tsx';
import { useInstantWrite } from '../../lib/instant-write.ts';
import { agentShown } from './agent-shown.ts';

export function useAgentProactiveWork(serverId: string, agentId: string) {
    const { client } = hausTrpc.useUtils();
    const { error, write } = useInstantWrite('inline');

    return {
        error,
        setProactiveWork: (proactiveWork: boolean) =>
            void write({
                field: 'proactiveWork',
                record: `agent:${agentId}`,
                send: () =>
                    client.agent.setProactiveWork.mutate({ agentId, proactiveWork, serverId }),
                shows: agentShown(serverId, agentId, (agent) => ({ ...agent, proactiveWork })),
            }),
    };
}
