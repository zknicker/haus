import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useServerList() {
    return hausTrpc.server.list.useQuery(undefined, queryPolicy.syncedSnapshot);
}
