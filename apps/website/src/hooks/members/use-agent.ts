import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useAgent(serverId: string, agentId: string | undefined) {
    return hausTrpc.agent.get.useQuery(
        { agentId: agentId ?? '', serverId },
        { ...queryPolicy.syncedSnapshot, enabled: agentId !== undefined }
    );
}

export function useStoppedAgentName(serverId: string, agentId: string): string | null {
    return (
        hausTrpc.agent.get.useQuery(
            { agentId, serverId },
            { ...queryPolicy.syncedSnapshot, select: selectStoppedName }
        ).data ?? null
    );
}

function selectStoppedName(agent: { availability: string; displayName: string }) {
    return agent.availability === 'stopped' ? agent.displayName : null;
}
