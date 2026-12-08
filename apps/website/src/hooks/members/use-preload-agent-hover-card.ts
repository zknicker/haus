import * as React from 'react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';
import { agentTurnsInput } from './use-agent-turns.ts';

export const agentHoverTurnRead = 10;

export function usePreloadAgentHoverCard(serverId: string, agentId: string) {
    const utils = hausTrpc.useUtils();
    return React.useCallback(() => {
        const input = { agentId, serverId };
        void utils.agent.get.prefetch(input, queryPolicy.syncedSnapshot);
        void utils.agent.context.prefetch(input, queryPolicy.syncedSnapshot);
        void utils.agent.turns.prefetch(
            agentTurnsInput(serverId, agentId, agentHoverTurnRead),
            queryPolicy.syncedSnapshot
        );
        void utils.computer.list.prefetch({ serverId }, queryPolicy.syncedSnapshot);
        void utils.modelConnections.list.prefetch({ serverId }, queryPolicy.syncedSnapshot);
    }, [agentId, serverId, utils]);
}
