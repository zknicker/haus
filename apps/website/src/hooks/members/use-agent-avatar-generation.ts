import * as React from 'react';
import { hausTrpc } from '../../lib/haus-server.tsx';

export function useAgentAvatarGeneration(serverId: string, agentId: string) {
    const mutation = hausTrpc.avatar.generate.useMutation();
    const { mutateAsync } = mutation;
    const generate = React.useCallback(
        (concept: string) => mutateAsync({ agentId, concept, serverId }),
        [agentId, mutateAsync, serverId]
    );

    return { ...mutation, generate };
}
