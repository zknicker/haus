import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useOpenDecisions(serverId: string) {
    return hausTrpc.decision.listOpen.useQuery({ serverId }, queryPolicy.syncedSnapshot);
}

export function useOpenDecisionCount(serverId: string) {
    return hausTrpc.decision.listOpen.useQuery(
        { serverId },
        { ...queryPolicy.syncedSnapshot, select: (decisions) => decisions.length }
    ).data;
}
