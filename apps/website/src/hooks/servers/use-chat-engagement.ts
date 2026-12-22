import type { ChatEngagement, ChatEngagementEvent, ChatEngagements } from '@haus/api';
import { getQueryKey } from '@trpc/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';
import { useTargetedReadCoalescer } from '../../lib/targeted-read-coalescer.ts';
import { useChatLost } from '../realtime/use-chat-lost.ts';
import { useSubscriptionRestart } from '../realtime/use-subscription-restart.ts';

const noEngagements: readonly ChatEngagement[] = [];

export function useChatEngagement(
    serverId: string,
    ownChatId: string | undefined,
    onEnded?: (event: Extract<ChatEngagementEvent, { type: 'chat.engagement.ended' }>) => void
) {
    const chatId = useChatLost(serverId, ownChatId) ? undefined : ownChatId;
    const utils = hausTrpc.useUtils();
    const coalescer = useTargetedReadCoalescer();
    const enabled = chatId !== undefined;
    const input = { chatId: chatId ?? '', serverId };
    const query = hausTrpc.chat.engagements.useQuery(input, {
        ...queryPolicy.volatileState,
        enabled,
    });

    const restart = useSubscriptionRestart(
        'chat.onEngagement',
        serverId,
        () => coalescer.invalidate({ queryKey: getQueryKey(hausTrpc.chat.engagements, input) }),
        `${serverId}:${chatId ?? ''}`,
        chatId
    );
    const { reset } = hausTrpc.chat.onEngagement.useSubscription(input, {
        enabled: enabled && restart.open,
        onComplete: () => restart.completed(reset),
        onError: (error) => restart.failed(error, reset),
        onData: (event) => {
            const key = { chatId: event.chatId, serverId: event.serverId };
            const current = utils.chat.engagements.getData(key);
            const next = current ? applyChatEngagementEvent(current, event) : current;
            if (next === current) {
                return;
            }
            utils.chat.engagements.setData(key, next);
            if (event.type === 'chat.engagement.ended') {
                onEnded?.(event);
            }
        },
        onStarted: () => restart.started(),
    });

    return query.data?.engagements ?? noEngagements;
}

export function applyChatEngagementEvent(current: ChatEngagements, event: ChatEngagementEvent) {
    const isEventRun = (engagement: ChatEngagement) =>
        engagement.agentId === event.agentId && engagement.runId === event.runId;
    const known = current.engagements.some(isEventRun);

    if (event.type === 'chat.engagement.started') {
        if (known) {
            return current;
        }
        return {
            engagements: [
                ...current.engagements,
                {
                    agentId: event.agentId,
                    chatId: event.chatId,
                    runId: event.runId,
                    startedAt: event.emittedAt,
                },
            ],
        } satisfies ChatEngagements;
    }

    return (
        known
            ? { engagements: current.engagements.filter((engagement) => !isEventRun(engagement)) }
            : current
    ) satisfies ChatEngagements;
}
