import { getQueryKey } from '@trpc/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';
import {
    type TargetedReadCoalescer,
    useTargetedReadCoalescer,
} from '../../lib/targeted-read-coalescer.ts';
import { useSubscriptionRestart } from './use-subscription-restart.ts';

export function useMcpUpdateStream(serverId: string | undefined) {
    const coalescer = useTargetedReadCoalescer();
    const stream = useSubscriptionRestart('mcp.onUpdated', serverId, () => {
        if (serverId) {
            applyMcpUpdate(coalescer, { serverId });
        }
    });

    const { reset } = hausTrpc.mcp.onUpdated.useSubscription(
        { serverId: serverId ?? '' },
        {
            enabled: serverId !== undefined && stream.open,
            onComplete: () => stream.completed(reset),
            onData: (event) => applyMcpUpdate(coalescer, event),
            onError: (error) => stream.failed(error, reset),
            onStarted: stream.started,
        }
    );
}

export function applyMcpUpdate(
    coalescer: TargetedReadCoalescer,
    { serverId }: { serverId: string }
) {
    for (const read of [
        hausTrpc.mcp.list,
        hausTrpc.mcp.amazonProduct,
        hausTrpc.github.installations,
        hausTrpc.github.installCandidates,
        hausTrpc.repo.access,
        hausTrpc.repo.reachable,
    ]) {
        coalescer.invalidate({ queryKey: getQueryKey(read, { serverId }) });
    }
}
