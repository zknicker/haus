import { getQueryKey } from '@trpc/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { useTargetedReadCoalescer } from '../../lib/targeted-read-coalescer.ts';
import { useSubscriptionRestart } from './use-subscription-restart.ts';

export function useTaskCheckoutsStream(serverId: string | undefined) {
    const coalescer = useTargetedReadCoalescer();
    const stream = useSubscriptionRestart('taskCheckout.onChanged', serverId, () => {
        if (serverId) {
            coalescer.invalidate({
                queryKey: getQueryKey(hausTrpc.taskCheckout.list, { serverId }),
            });
        }
    });

    const { reset } = hausTrpc.taskCheckout.onChanged.useSubscription(
        { serverId: serverId ?? '' },
        {
            enabled: serverId !== undefined && stream.open,
            onComplete: () => stream.completed(reset),
            onData: (task) =>
                coalescer.invalidate({ queryKey: getQueryKey(hausTrpc.taskCheckout.list, task) }),
            onError: (error) => stream.failed(error, reset),
            onStarted: stream.started,
        }
    );
}
