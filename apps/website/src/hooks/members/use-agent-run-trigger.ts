import type { AgentTurnTrigger } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useAgentRunTrigger(
    serverId: string,
    agentId: string,
    runId: string | null
): AgentTurnTrigger | null | undefined {
    const enabled = Boolean(serverId && agentId && runId);
    const query = hausTrpc.agent.runTrigger.useQuery(
        { agentId, runId: runId ?? 'run_missing', serverId },
        { ...queryPolicy.syncedSnapshot, enabled }
    );
    if (!enabled) {
        return null;
    }
    if (query.data) {
        return query.data.trigger;
    }
    return query.isError ? null : undefined;
}
