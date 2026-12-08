import { hausTrpc } from '../../lib/haus-server.tsx';
import { withSaveErrorToast } from '../../lib/saving-toast.ts';
import { refreshAgentState } from '../members/agent-refresh.ts';

export function useStopTask(serverId: string, agentId: string | null) {
    const utils = hausTrpc.useUtils();
    const mutation = hausTrpc.agent.stop.useMutation({
        onSuccess: (_state, input) =>
            Promise.all([
                refreshAgentState(utils, serverId, input.agentId),
                utils.task.get.invalidate(),
            ]),
    });
    return {
        isStopping: mutation.isPending,
        stop: () => {
            if (agentId) {
                void withSaveErrorToast(() => mutation.mutateAsync({ agentId, serverId })).catch(
                    () => undefined
                );
            }
        },
    };
}
