import type { AgentActivityEvent } from '@haus/api';
import { useQueryClient } from '@tanstack/react-query';
import { getQueryKey } from '@trpc/react-query';
import * as React from 'react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';
import { useTargetedReadCoalescer } from '../../lib/targeted-read-coalescer.ts';
import { useAgents } from '../members/use-agents.ts';
import { useSubscriptionRestart } from '../realtime/use-subscription-restart.ts';
import { patchAgentActivityHistory, recoverServerAgentHistory } from './agent-history-cache.ts';
import {
    type CurrentAgentActivity,
    type CurrentAgentActivityLiveOverlay,
    filterCurrentAgentActivityByAvailability,
    mergeCurrentAgentActivityLiveEvent,
    reconcileCurrentAgentActivity,
} from './current-agent-activity.ts';

export type AgentActivityListener = (event: AgentActivityEvent) => void;

export interface CurrentAgentActivityContextValue {
    activities: readonly CurrentAgentActivity[];
    isSnapshotReady: boolean;
    serverId: string | undefined;
}

type SubscribeToActivity = (listener: AgentActivityListener) => () => void;

const CurrentAgentActivityContext = React.createContext<CurrentAgentActivityContextValue | null>(
    null
);
const AgentActivitySubscriptionContext = React.createContext<SubscribeToActivity | null>(null);

export function useCurrentAgentActivity(
    serverId: string | undefined,
    onEvent?: AgentActivityListener
) {
    const coalescer = useTargetedReadCoalescer();
    const [liveState, setLiveState] = React.useState<{
        byAgentId: ReadonlyMap<string, CurrentAgentActivityLiveOverlay>;
        serverId: string | undefined;
    }>({ byAgentId: new Map(), serverId });
    const query = hausTrpc.agent.activeActivity.useQuery(
        { serverId: serverId ?? '' },
        {
            ...queryPolicy.volatileState,
            enabled: serverId !== undefined,
        }
    );

    const restart = useSubscriptionRestart('agent.onActivity', serverId, () => {
        if (serverId) {
            coalescer.invalidate({
                queryKey: getQueryKey(hausTrpc.agent.activeActivity, { serverId }),
            });
            recoverServerAgentHistory(coalescer, serverId);
        }
    });

    const { reset } = hausTrpc.agent.onActivity.useSubscription(
        { serverId: serverId ?? '' },
        {
            enabled: serverId !== undefined && restart.open,
            onComplete: () => restart.completed(reset),
            onError: (error) => restart.failed(error, reset),
            onData: (event) => {
                if (event.serverId !== serverId) {
                    return;
                }
                onEvent?.(event);
                setLiveState((current) => {
                    const currentEvents =
                        current.serverId === event.serverId ? current.byAgentId : new Map();
                    const previous = currentEvents.get(event.agentId);
                    const merged = mergeCurrentAgentActivityLiveEvent(previous, event);
                    if (merged === previous) {
                        return current;
                    }
                    const next = new Map(currentEvents);
                    next.set(event.agentId, merged);
                    return { byAgentId: next, serverId: event.serverId };
                });
            },
            onStarted: () => {
                restart.started();
                setLiveState({ byAgentId: new Map(), serverId });
            },
        }
    );

    const activities = React.useMemo(
        () =>
            reconcileCurrentAgentActivity(
                query.data?.activities ?? [],
                liveState.serverId === serverId ? [...liveState.byAgentId.values()] : []
            ),
        [liveState, query.data?.activities, serverId]
    );
    return { data: query.data ? { activities } : undefined, isSuccess: query.isSuccess };
}

export function AgentActivityProvider({
    children,
    serverId,
}: {
    children: React.ReactNode;
    serverId: string;
}) {
    const [listeners] = React.useState(() => new Set<AgentActivityListener>());
    const subscribeToActivity = React.useCallback(
        (listener: AgentActivityListener) => {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
        [listeners]
    );
    const queryClient = useQueryClient();
    const query = useCurrentAgentActivity(serverId, (event) => {
        patchAgentActivityHistory(queryClient, event);
        for (const listener of listeners) {
            listener(event);
        }
    });
    const agents = useAgents(serverId);
    const activities = React.useMemo(
        () =>
            filterCurrentAgentActivityByAvailability(
                query.data?.activities ?? [],
                agents.data ?? []
            ),
        [agents.data, query.data?.activities]
    );
    const value = React.useMemo<CurrentAgentActivityContextValue>(
        () => ({
            activities,
            isSnapshotReady: query.isSuccess && agents.isSuccess,
            serverId,
        }),
        [activities, agents.isSuccess, query.isSuccess, serverId]
    );

    let workState: ServerWorkState = 'unsettled';
    if (value.isSnapshotReady) {
        workState = activities.length > 0 ? 'working' : 'quiet';
    }

    return (
        <AgentActivitySubscriptionContext value={subscribeToActivity}>
            <ServerWorkStateContext value={workState}>
                <CurrentAgentActivityContext value={value}>{children}</CurrentAgentActivityContext>
            </ServerWorkStateContext>
        </AgentActivitySubscriptionContext>
    );
}

export function useOptionalServerWorkState() {
    return React.use(ServerWorkStateContext);
}

export type ServerWorkState = 'quiet' | 'unsettled' | 'working';

const ServerWorkStateContext = React.createContext<ServerWorkState | null>(null);

export function useOptionalCurrentAgentActivity() {
    return React.use(CurrentAgentActivityContext);
}

export function useAgentActivityListener(listener: AgentActivityListener) {
    const subscribe = React.use(AgentActivitySubscriptionContext);
    const latest = React.useRef(listener);
    React.useLayoutEffect(() => {
        latest.current = listener;
    });
    React.useEffect(() => subscribe?.((event) => latest.current(event)), [subscribe]);
}
