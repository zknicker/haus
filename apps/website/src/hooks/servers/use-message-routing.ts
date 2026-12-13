import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useMessageRouting(serverId: string, messageId: string) {
    return hausTrpc.chat.messageRouting.useQuery(
        { serverId, messageId },
        { ...queryPolicy.syncedSnapshot, staleTime: Number.POSITIVE_INFINITY }
    );
}
