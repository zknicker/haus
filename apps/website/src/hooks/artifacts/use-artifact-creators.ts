import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useArtifactCreators(serverId: string) {
    return hausTrpc.artifact.creators.useQuery({ serverId }, queryPolicy.syncedSnapshot);
}
