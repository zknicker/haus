import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useConnection(serverId: string, connectionId: string | undefined) {
    return hausTrpc.mcp.list.useQuery(
        { serverId },
        {
            ...queryPolicy.syncedSnapshot,
            enabled: connectionId !== undefined,
            select: (connections) =>
                connections.find((connection) => connection.id === connectionId) ?? null,
        }
    );
}
