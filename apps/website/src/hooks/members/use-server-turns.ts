import type { AgentTurn, ServerTurnsCursor } from '@haus/api';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { getQueryKey } from '@trpc/react-query';
import * as React from 'react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

const pageSize = 30;

export function useServerTurns(serverId: string, agentIds?: readonly string[]) {
    const utils = hausTrpc.useUtils();
    const input = {
        ...(agentIds ? { agentIds: [...agentIds].sort() } : {}),
        limit: pageSize,
        serverId,
    };
    const queryKey = getQueryKey(hausTrpc.agent.serverTurns, input, 'infinite');

    const query = useInfiniteQuery({
        ...queryPolicy.syncedSnapshot,
        enabled: Boolean(serverId),
        getNextPageParam: (page: { nextBefore: ServerTurnsCursor | null }) =>
            page.nextBefore ?? undefined,
        initialPageParam: undefined as ServerTurnsCursor | undefined,
        placeholderData: keepPreviousData,
        queryFn: async ({ pageParam }) =>
            await utils.client.agent.serverTurns.query(
                pageParam ? { ...input, before: pageParam } : input
            ),
        queryKey,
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

function dedupeTurns(pages: readonly { turns: readonly AgentTurn[] }[] | undefined): AgentTurn[] {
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
