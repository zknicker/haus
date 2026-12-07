import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import * as React from 'react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import {
    indexOutlines,
    isSettledOutlineEntry,
    readTurnOutlines,
    turnOutlinesKey,
} from '../members/turn-outlines.ts';

export function useTaskRunOutlines(input: {
    agentId: string | null;
    enabled: boolean;
    runIds: readonly string[];
    serverId: string;
}) {
    const { agentId, enabled, serverId } = input;
    const client = useQueryClient();
    const utils = hausTrpc.useUtils();
    const runIds = [...input.runIds].sort();
    const outlines = useQuery({
        enabled: enabled && Boolean(agentId) && runIds.length > 0,
        placeholderData: keepPreviousData,
        queryFn: () =>
            readTurnOutlines({
                agentId: agentId ?? '',
                client,
                fetch: async (pending) =>
                    (
                        await utils.client.agent.executionOutlines.query({
                            agentId: agentId ?? '',
                            runIds: pending,
                            serverId,
                        })
                    ).outlines,
                runIds,
                serverId,
            }),
        queryKey: [...turnOutlinesKey(serverId, agentId ?? ''), runIds],
        refetchOnReconnect: false,
        retry: false,
        staleTime: (query) =>
            query.state.data?.every(isSettledOutlineEntry) ? Number.POSITIVE_INFINITY : 0,
    });
    return React.useMemo(() => indexOutlines(outlines.data), [outlines.data]);
}
