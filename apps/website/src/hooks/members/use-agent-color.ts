import type { AgentColor } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { savedOrThrow, useInstantWrite } from '../../lib/instant-write.ts';
import { agentShown } from './agent-shown.ts';

export function useAgentColor(serverId: string, agentId: string) {
    const { client } = hausTrpc.useUtils();
    const { error, write } = useInstantWrite('inline');

    return {
        error,
        setColor: (color: AgentColor | null) =>
            savedOrThrow(
                write({
                    field: 'color',
                    record: `agent:${agentId}`,
                    send: () => client.agent.setColor.mutate({ agentId, color, serverId }),
                    shows: agentShown(serverId, agentId, (agent) => ({ ...agent, color })),
                })
            ),
    };
}
