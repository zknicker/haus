import {
    keepPreviousData,
    type QueryClient,
    queryOptions,
    useQuery,
    useQueryClient,
} from '@tanstack/react-query';
import * as React from 'react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import {
    indexOutlines,
    isSettledOutlineEntry,
    readTurnOutlines,
    turnOutlinesKey,
} from '../members/turn-outlines.ts';

export function taskRunOutlinesQueryOptions({
    agentId,
    queryClient,
    serverId,
    utils,
    ...input
}: {
    agentId: string;
    queryClient: QueryClient;
    runIds: readonly string[];
    serverId: string;
    utils: Pick<ReturnType<typeof hausTrpc.useUtils>, 'client'>;
}) {
    const runIds = [...input.runIds].sort();
    return queryOptions({
        queryFn: () =>
            readTurnOutlines({
                agentId,
                client: queryClient,
                fetch: async (pending) =>
                    (
                        await utils.client.agent.executionOutlines.query({
                            agentId,
                            runIds: pending,
                            serverId,
                        })
                    ).outlines,
                runIds,
                serverId,
            }),
        queryKey: [...turnOutlinesKey(serverId, agentId), runIds],
        refetchOnReconnect: false,
        retry: false,
        staleTime: (query) =>
            query.state.data?.every(isSettledOutlineEntry) ? Number.POSITIVE_INFINITY : 0,
    });
}

export function useTaskRunOutlines(input: {
    agentId: string | null;
    enabled: boolean;
    runIds: readonly string[];
    serverId: string;
}) {
    const { agentId, enabled, runIds, serverId } = input;
    const queryClient = useQueryClient();
    const utils = hausTrpc.useUtils();
    const { data, isLoading } = useQuery({
        ...taskRunOutlinesQueryOptions({
            agentId: agentId ?? '',
            queryClient,
            runIds,
            serverId,
            utils,
        }),
        enabled: enabled && Boolean(agentId) && runIds.length > 0,
        placeholderData: keepPreviousData,
    });
    const outlines = React.useMemo(() => indexOutlines(data), [data]);
    return { isLoading, outlines };
}
