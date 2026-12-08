import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export const REMINDER_HISTORY_LIMIT = 200;

export function useAgentReminderHistory(serverId: string, agentId: string, enabled: boolean) {
    return hausTrpc.reminder.history.useQuery(
        { agentId, limit: REMINDER_HISTORY_LIMIT, serverId },
        { ...queryPolicy.syncedSnapshot, enabled }
    );
}
