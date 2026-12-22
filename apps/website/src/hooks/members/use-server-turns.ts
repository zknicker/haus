import type { AgentTurn, ServerTurnsCursor } from '@haus/api';
import { infiniteQueryOptions, keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { getQueryKey } from '@trpc/react-query';
import * as React from 'react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

const pageSize = 30;

export function serverTurnsQueryOptions(
    { client }: Pick<ReturnType<typeof hausTrpc.useUtils>, 'client'>,
    serverId: string,
    agentIds?: readonly string[]
) {
    const input = {
        ...(agentIds ? { agentIds: [...agentIds].sort() } : {}),
        limit: pageSize,
        serverId,
    };
    return infiniteQueryOptions({
        ...queryPolicy.syncedSnapshot,
        getNextPageParam: (page: { nextBefore: ServerTurnsCursor | null }) =>
            page.nextBefore ?? undefined,
        initialPageParam: undefined as ServerTurnsCursor | undefined,
        queryFn: async ({ pageParam }) =>
            await client.agent.serverTurns.query(
                pageParam ? { ...input, before: pageParam } : input
            ),
        queryKey: getQueryKey(hausTrpc.agent.serverTurns, input, 'infinite'),
    });
}

export function useServerTurns(serverId: string, agentIds?: readonly string[]) {
    const utils = hausTrpc.useUtils();
    const query = useInfiniteQuery({
        ...serverTurnsQueryOptions(utils, serverId, agentIds),
        enabled: Boolean(serverId),
        placeholderData: keepPreviousData,
    });
    const pages = query.data?.pages;
    const turns = React.useMemo<AgentTurn[]>(() => dedupeTurns(pages), [pages]);

    return {
        error: query.error,
        hasMore: Boolean(query.hasNextPage),
        isFetchingMore: query.isFetchingNextPage,
        isPending: query.isPending,
        loadMore: () => void query.fetchNextPage(),
        turns,
    };
}

function dedupeTurns(pages: readonly { turns: readonly AgentTurn[] }[] | undefined) {
    const seen = new Set<string>();
    return (pages ?? []).flatMap((page) =>
        page.turns.filter((turn) => {
            const key = `${turn.agentId}:${turn.runId}`;
            if (seen.has(key)) {
                return false;
            }
            seen.add(key);
            return true;
        })
    );
}
