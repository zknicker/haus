import type { AgentExecutionOutline } from '@haus/api';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';
import {
    createReadGate,
    indexOutlines,
    isSettledOutlineEntry,
    readTurnOutlines,
    turnOutlinesKey,
} from './turn-outlines.ts';

const outlinesGcMs = 30 * 60_000;

const outlineReads = createReadGate(3);

export function useTurnOutlines({
    agentId,
    enabled,
    runIds,
    serverId,
}: {
    agentId: string;
    enabled: boolean;
    runIds: readonly string[];
    serverId: string;
}): ReadonlyMap<string, AgentExecutionOutline> {
    const client = useQueryClient();
    const utils = hausTrpc.useUtils();
    const sorted = [...runIds].sort();

    const outlines = useQuery({
        enabled: enabled && sorted.length > 0,
        gcTime: outlinesGcMs,
        queryFn: () =>
            readTurnOutlines({
                agentId,
                client,
                fetch: async (pending) =>
                    (
                        await outlineReads(() =>
                            utils.client.agent.executionOutlines.query({
                                agentId,
                                runIds: pending,
                                serverId,
                            })
                        )
                    ).outlines,
                runIds: sorted,
                serverId,
            }),
        queryKey: [...turnOutlinesKey(serverId, agentId), sorted],
        refetchOnReconnect: false,
        retry: false,
        staleTime: (query) =>
            query.state.data?.every(isSettledOutlineEntry) ? Number.POSITIVE_INFINITY : 0,
    });
    return indexOutlines(outlines.data);
}
