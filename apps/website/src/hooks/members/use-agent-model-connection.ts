import { hausTrpc } from '../../lib/haus-server.tsx';
import { useInstantWrite } from '../../lib/instant-write.ts';
import { showSaveError } from '../../lib/saving-toast.ts';
import { agentShown } from './agent-shown.ts';

export function useAgentModelConnection(serverId: string, agentId: string) {
    const { client } = hausTrpc.useUtils();
    const { write } = useInstantWrite(showSaveError);

    return {
        assign: (connectionId: string | null) =>
            write({
                field: 'modelConnectionId',
                record: `agent:${agentId}`,
                send: () =>
                    client.modelConnections.assignAgent.mutate({ agentId, connectionId, serverId }),
                shows: agentShown(serverId, agentId, (agent) => ({
                    ...agent,
                    modelConnectionId: connectionId,
                })),
            }),
    };
}
