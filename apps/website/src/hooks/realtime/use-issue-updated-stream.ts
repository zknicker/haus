import { useQueryClient } from '@tanstack/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { useTargetedReadCoalescer } from '../../lib/targeted-read-coalescer.ts';
import { invalidateIssueDetails, invalidateIssueLists, refreshIssueReads } from './issue-reads.ts';
import { invalidateOpenDecisions } from './use-decision-changed-stream.ts';
import { useSubscriptionRestart } from './use-subscription-restart.ts';

export function useIssueUpdatedStream(serverId: string | undefined) {
    const coalescer = useTargetedReadCoalescer();
    const queryClient = useQueryClient();
    const stream = useSubscriptionRestart('issue.onUpdated', serverId, () => {
        if (serverId) {
            invalidateIssueLists(coalescer, serverId);
            invalidateIssueDetails(coalescer, serverId);
            invalidateOpenDecisions(coalescer, serverId);
        }
    });
    const { reset } = hausTrpc.issue.onUpdated.useSubscription(
        { serverId: serverId ?? '' },
        {
            enabled: serverId !== undefined && stream.open,
            onComplete: () => stream.completed(reset),
            onData: (event) => {
                refreshIssueReads(coalescer, queryClient, event);
                if (event.decisionLinkChanged) {
                    invalidateOpenDecisions(coalescer, event.serverId);
                }
            },
            onError: (error) => stream.failed(error, reset),
            onStarted: stream.started,
        }
    );
}
