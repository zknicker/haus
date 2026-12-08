import { type ConnectionChipKind, chipConnection } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export type ChipAvailability = 'absent' | 'available' | 'error' | 'loading';

export type RenderedChipAvailability = Exclude<ChipAvailability, 'absent'>;

export function useConnectionChip(serverId: string, kind: ConnectionChipKind): ChipAvailability {
    const provided = hausTrpc.mcp.list.useQuery(
        { serverId },
        {
            ...queryPolicy.syncedSnapshot,
            select: (connections) => chipConnection(kind, connections) !== undefined,
        }
    );
    if (provided.data === undefined) {
        return provided.isError ? 'error' : 'loading';
    }
    return provided.data ? 'available' : 'absent';
}
