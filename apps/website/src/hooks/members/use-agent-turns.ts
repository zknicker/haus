import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

const turnLimit = 50;

export function agentTurnsInput(serverId: string, agentId: string, limit = turnLimit) {
    return { agentId, limit, serverId };
}

export function useAgentTurns(serverId: string, agentId: string, limit = turnLimit) {
    return hausTrpc.agent.turns.useQuery(agentTurnsInput(serverId, agentId, limit), {
        ...queryPolicy.syncedSnapshot,
        enabled: Boolean(serverId && agentId),
    });
}

export function useAgentTurn(serverId: string, agentId: string, runId: string | null) {
    return hausTrpc.agent.turns.useQuery(
        { agentId, limit: 1, runId: runId ?? 'run_missing', serverId },
        {
            ...queryPolicy.syncedSnapshot,
            enabled: Boolean(serverId && agentId && runId),
        }
    );
}
