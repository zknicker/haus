import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

const unbatched = { context: { skipBatch: true } };

export function useConnectionPresetIcons(serverId: string) {
    return hausTrpc.mcp.presetIcons.useQuery(
        { serverId },
        { ...queryPolicy.localConfig, trpc: unbatched }
    );
}
