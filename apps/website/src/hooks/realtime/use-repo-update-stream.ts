import { getQueryKey } from '@trpc/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';
import {
    type TargetedReadCoalescer,
    useTargetedReadCoalescer,
} from '../../lib/targeted-read-coalescer.ts';
import { useSubscriptionRestart } from './use-subscription-restart.ts';

/**
 * `repo.onUpdated`: the Server's repo list changed (a repo added or removed, a
 * Device folder linked, changed, removed, or recorded as a Haus clone). It
 * moves the Repositories list and the Add repository picker's `onServer` marks.
 */
export function useRepoUpdateStream(serverId: string | undefined) {
    const coalescer = useTargetedReadCoalescer();
    const stream = useSubscriptionRestart('repo.onUpdated', serverId, () => {
        if (serverId) {
            applyRepoUpdate(coalescer, { serverId });
        }
    });

    const { reset } = hausTrpc.repo.onUpdated.useSubscription(
        { serverId: serverId ?? '' },
        {
            enabled: serverId !== undefined && stream.open,
            onComplete: () => stream.completed(reset),
            onData: (event) => applyRepoUpdate(coalescer, event),
            onError: (error) => stream.failed(error, reset),
            onStarted: stream.started,
        }
    );
}

export function applyRepoUpdate(coalescer: TargetedReadCoalescer, { serverId }: { serverId: string }) {
    coalescer.invalidate({ queryKey: getQueryKey(hausTrpc.repo.list, { serverId }) });
    coalescer.invalidate({ queryKey: getQueryKey(hausTrpc.repo.reachable, { serverId }) });
}
