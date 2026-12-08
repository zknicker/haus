import type {
    AgentActivityEvent,
    AgentActivityHistoryInput,
    AgentActivityHistoryPage,
    AgentLifecycleEvent,
} from '@haus/api';
import type { Query, QueryClient } from '@tanstack/react-query';
import { getQueryKey } from '@trpc/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';

export function patchAgentActivityHistory(queryClient: QueryClient, event: AgentActivityEvent) {
    for (const query of queryClient.getQueryCache().findAll({ queryKey: activityHistoryKey })) {
        const input = activityInputOf(query);
        if (!coversEvent(input, event)) {
            continue;
        }
        if (query.state.fetchStatus === 'fetching') {
            rereadAfterFetch(queryClient, query);
            continue;
        }
        const page = query.state.data as AgentActivityHistoryPage | undefined;
        if (!page) {
            continue;
        }
        const next = insertActivityEvent(page, event);
        if (next === page) {
            continue;
        }
        queryClient.setQueryData(query.queryKey, next);
        if (!page.runTriggers.some((entry) => entry.runId === event.runId)) {
            void queryClient.invalidateQueries({ exact: true, queryKey: query.queryKey });
        }
    }
}

export function invalidateServerAgentHistory(queryClient: QueryClient, serverId: string) {
    const onServer = (query: Query) => activityInputOf(query)?.serverId === serverId;
    return Promise.all([
        queryClient.invalidateQueries({ predicate: onServer, queryKey: activityHistoryKey }),
        queryClient.invalidateQueries({
            predicate: onServer,
            queryKey: getQueryKey(hausTrpc.agent.turns, undefined, 'query'),
        }),
        queryClient.invalidateQueries({
            queryKey: getQueryKey(hausTrpc.agent.serverTurns, { serverId }, 'infinite'),
        }),
        queryClient.invalidateQueries({
            predicate: onServer,
            queryKey: getQueryKey(hausTrpc.stats.agentUsage, undefined, 'query'),
        }),
    ]);
}

export function invalidateSettledAgentHistory(
    queryClient: QueryClient,
    event: Pick<AgentLifecycleEvent, 'agentId' | 'phase' | 'serverId'>
) {
    if (event.phase !== 'settled') {
        return Promise.resolve();
    }
    const scope = { agentId: event.agentId, serverId: event.serverId };
    return Promise.all([
        queryClient.invalidateQueries({
            queryKey: getQueryKey(hausTrpc.agent.turns, scope, 'query'),
        }),
        queryClient.invalidateQueries({
            predicate: (query) => {
                const input = activityInputOf(query);
                return Boolean(input && sameAgent(input, event) && !input.before);
            },
            queryKey: activityHistoryKey,
        }),
        queryClient.invalidateQueries({
            queryKey: getQueryKey(
                hausTrpc.agent.serverTurns,
                { serverId: event.serverId },
                'infinite'
            ),
        }),
        queryClient.invalidateQueries({
            queryKey: getQueryKey(hausTrpc.stats.agentUsage, scope, 'query'),
        }),
    ]);
}

export function insertActivityEvent(
    page: AgentActivityHistoryPage,
    event: AgentActivityEvent
): AgentActivityHistoryPage {
    if (page.events.some((candidate) => candidate.id === event.id)) {
        return page;
    }
    const events = [...page.events];
    const runStart = events.findIndex((candidate) => candidate.runId === event.runId);
    if (runStart === -1) {
        events.unshift(event);
    } else {
        let index = runStart;
        while (
            index < events.length &&
            events[index]?.runId === event.runId &&
            (events[index]?.position ?? 0) > event.position
        ) {
            index += 1;
        }
        events.splice(index, 0, event);
    }
    return { ...page, events };
}

type CachedActivityInput = Omit<AgentActivityHistoryInput, 'limit'> & { limit?: number };

const activityHistoryKey = getQueryKey(hausTrpc.agent.activityHistory, undefined, 'query');

const pendingRereads = new WeakSet<Query>();

function rereadAfterFetch(queryClient: QueryClient, query: Query) {
    if (pendingRereads.has(query)) {
        return;
    }
    pendingRereads.add(query);
    const queryCache = queryClient.getQueryCache();
    const unsubscribe = queryCache.subscribe((cacheEvent) => {
        if (cacheEvent.query !== query) {
            return;
        }
        if (cacheEvent.type !== 'removed' && query.state.fetchStatus === 'fetching') {
            return;
        }
        unsubscribe();
        pendingRereads.delete(query);
        if (cacheEvent.type !== 'removed') {
            void queryClient.invalidateQueries({ exact: true, queryKey: query.queryKey });
        }
    });
}

function activityInputOf(query: Query): CachedActivityInput | null {
    const [, meta] = query.queryKey as [unknown, { input?: CachedActivityInput } | undefined];
    return meta?.input ?? null;
}

function coversEvent(input: CachedActivityInput | null, event: AgentActivityEvent) {
    return Boolean(
        input &&
        sameAgent(input, event) &&
        !input.before &&
        (input.runId === undefined || input.runId === event.runId)
    );
}

function sameAgent(
    input: Pick<AgentActivityHistoryInput, 'agentId' | 'serverId'>,
    event: { agentId: string; serverId: string }
) {
    return input.agentId === event.agentId && input.serverId === event.serverId;
}
