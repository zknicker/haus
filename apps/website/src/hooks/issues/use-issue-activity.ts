import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';
import { useTabPresence } from '../desktop-tabs/tab-presence.ts';

export function useIssueActivity(serverId: string) {
    const { shown } = useTabPresence();
    return hausTrpc.issue.activity.useQuery(
        { serverId },
        {
            ...queryPolicy.syncedSnapshot,
            enabled: shown,
            refetchInterval: shown ? 60_000 : false,
        }
    );
}
