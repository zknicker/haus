import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useInstallationTriggers(serverId: string, enabled: boolean) {
    return hausTrpc.trigger.list.useQuery({ serverId }, { ...queryPolicy.syncedSnapshot, enabled });
}
