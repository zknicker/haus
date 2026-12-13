import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useHostSkillFile({
    computerId,
    serverId,
    sourceId,
}: {
    computerId: string;
    serverId: string;
    sourceId: string | null;
}) {
    return hausTrpc.computer.skillFile.useQuery(
        { computerId, serverId, sourceId: sourceId ?? '' },
        { ...queryPolicy.computerSnapshot, enabled: sourceId !== null, retry: false }
    );
}
