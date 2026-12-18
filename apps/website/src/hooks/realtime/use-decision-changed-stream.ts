import type { DecisionChangedEvent } from '@haus/api';
import { getQueryKey } from '@trpc/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';
import {
    type TargetedReadCoalescer,
    useTargetedReadCoalescer,
} from '../../lib/targeted-read-coalescer.ts';
import { useMembers } from '../servers/use-members.ts';
import { useSubscriptionRestart } from './use-subscription-restart.ts';

export function useDecisionChangedStream(serverId: string | undefined) {
    const coalescer = useTargetedReadCoalescer();
    const viewerUserId = useMembers(serverId).data?.viewerUserId;
    const stream = useSubscriptionRestart('decision.onChanged', serverId, () => {
        if (serverId) {
            coalescer.recoverTranscriptLists({ serverId });
            invalidateOpenDecisions(coalescer, serverId);
        }
    });

    const { reset } = hausTrpc.decision.onChanged.useSubscription(
        { serverId: serverId ?? '' },
        {
            enabled: serverId !== undefined && stream.open,
            onComplete: () => stream.completed(reset),
            onData: (event) => applyDecisionChange(coalescer, event, viewerUserId),
            onError: (error) => stream.failed(error, reset),
            onStarted: stream.started,
        }
    );
}

export function applyDecisionChange(
    coalescer: TargetedReadCoalescer,
    event: DecisionChangedEvent,
    viewerUserId: string | undefined
) {
    coalescer.noteMessageAnnotated({
        chatId: event.chatId,
        messageId: event.messageId,
        serverId: event.serverId,
    });
    if (event.addresseeUserId === viewerUserId) {
        invalidateOpenDecisions(coalescer, event.serverId);
    }
}

export function invalidateOpenDecisions(coalescer: TargetedReadCoalescer, serverId: string) {
    coalescer.invalidate({ queryKey: getQueryKey(hausTrpc.decision.listOpen, { serverId }) });
}
