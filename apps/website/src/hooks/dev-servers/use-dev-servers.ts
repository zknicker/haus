import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useDevServers(task: { serverId: string; taskId: string }) {
    return hausTrpc.devServer.list.useQuery(task, queryPolicy.syncedSnapshot).data;
}
