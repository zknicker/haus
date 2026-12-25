import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';
import { usePanePresence } from '../desktop-panes/pane-presence.ts';

export function useIssueActivity(serverId: string) {
    const { shown } = usePanePresence();
    return hausTrpc.issue.activity.useQuery(
        { serverId },
        {
            ...queryPolicy.syncedSnapshot,
            enabled: shown,
        }
    );
}
