import { hausTrpc } from '../../lib/haus-server.tsx';
import { savedOrThrow, useInstantWrite } from '../../lib/instant-write.ts';
import { agentShown } from './agent-shown.ts';

export interface AgentIdentityDraft {
    description: string;
    displayName: string;
    handleChange?: { from: string; to: string };
}

export function useAgentIdentity(serverId: string, agentId: string) {
    const { client } = hausTrpc.useUtils();
    const { error, write } = useInstantWrite('inline');

    return {
        error,
        save: (identity: AgentIdentityDraft) => {
            const { handleChange } = identity;
            const description = identity.description.trim() || null;
            const displayName = identity.displayName.trim();
            return savedOrThrow(
                write({
                    field: 'identity',
                    record: `agent:${agentId}`,
                    send: () =>
                        client.agent.updateProfile.mutate({
                            agentId,
                            description,
                            displayName,
                            handleChange,
                            serverId,
                        }),
                    shows: agentShown(serverId, agentId, (agent) => ({
                        ...agent,
                        description,
                        displayName,
                        handle: handleChange?.to ?? agent.handle,
                    })),
                })
            );
        },
    };
}
