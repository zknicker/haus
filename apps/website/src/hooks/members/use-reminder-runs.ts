import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useReminderRuns(serverId: string, reminderId: string, enabled: boolean) {
    return hausTrpc.reminder.runs.useQuery(
        { reminderId, serverId },
        { ...queryPolicy.syncedSnapshot, enabled }
    );
}
