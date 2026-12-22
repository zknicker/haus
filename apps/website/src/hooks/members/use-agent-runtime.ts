import type { ConfigureAgentInput } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { savedOrThrow, useInstantWrite } from '../../lib/instant-write.ts';
import { withSavingToast } from '../../lib/saving-toast.ts';
import { agentShown } from './agent-shown.ts';

export function useAgentRuntime(serverId: string, agentId: string) {
    const { client } = hausTrpc.useUtils();
    const { error, write } = useInstantWrite('inline');

    return {
        error,
        save: (draft: Pick<ConfigureAgentInput, 'modelId' | 'runtimeId' | 'reasoningEffort'>) =>
            withSavingToast(() =>
                savedOrThrow(
                    write({
                        field: 'runtime',
                        record: `agent:${agentId}`,
                        send: () => client.agent.configure.mutate({ agentId, serverId, ...draft }),
                        shows: agentShown(serverId, agentId, (agent) => ({
                            ...agent,
                            desiredModelId: draft.modelId,
                            desiredReasoningEffort:
                                draft.reasoningEffort ?? agent.desiredReasoningEffort,
                            desiredRuntimeId: draft.runtimeId,
                        })),
                    })
                )
            ),
    };
}
