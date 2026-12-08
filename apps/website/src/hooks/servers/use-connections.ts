import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useConnections(serverId: string) {
    return hausTrpc.mcp.list.useQuery({ serverId }, queryPolicy.syncedSnapshot);
}
