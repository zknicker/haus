import { getQueryKey } from '@trpc/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';
import {
    type TargetedReadCoalescer,
    useTargetedReadCoalescer,
} from '../../lib/targeted-read-coalescer.ts';
import type { RealtimeServer } from './realtime-server.ts';
import { useSubscriptionRestart } from './use-subscription-restart.ts';

export function useServerUpdateStream(server: RealtimeServer) {
    const coalescer = useTargetedReadCoalescer();
    const stream = useSubscriptionRestart('server.onUpdated', server.id, () =>
        applyServerUpdate(coalescer, server)
    );

    const { reset } = hausTrpc.server.onUpdated.useSubscription(
        { serverId: server.id },
        {
            enabled: stream.open,
            onComplete: () => stream.completed(reset),
            onData: () => applyServerUpdate(coalescer, server),
            onError: (error) => stream.failed(error, reset),
            onStarted: stream.started,
        }
    );
}

export function applyServerUpdate(coalescer: TargetedReadCoalescer, server: RealtimeServer) {
    coalescer.invalidate({ queryKey: getQueryKey(hausTrpc.server.bySlug, { slug: server.slug }) });
    coalescer.invalidate({ queryKey: getQueryKey(hausTrpc.server.list) });
    coalescer.invalidate({
        queryKey: getQueryKey(hausTrpc.server.settings, { serverId: server.id }),
    });
}
