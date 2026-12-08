import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useServer(slug: string, enabled = true) {
    return hausTrpc.server.bySlug.useQuery({ slug }, { ...queryPolicy.syncedSnapshot, enabled });
}
