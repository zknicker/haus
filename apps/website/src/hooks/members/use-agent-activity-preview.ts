import type { AgentActivityHistoryPage } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

const previewEventLimit = 5;

export function useAgentActivityPreview(serverId: string, agentId: string) {
    return hausTrpc.agent.activityHistory.useQuery(
        { agentId, limit: previewEventLimit, serverId },
        { ...queryPolicy.syncedSnapshot, select: selectActivityPreview }
    );
}

export function selectActivityPreview(page: AgentActivityHistoryPage) {
    return (
        page.events.length <= previewEventLimit
            ? page
            : { ...page, events: page.events.slice(0, previewEventLimit) }
    ) satisfies AgentActivityHistoryPage;
}
