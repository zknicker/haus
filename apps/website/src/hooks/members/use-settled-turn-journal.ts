import type { AgentExecutionJournalResult } from '@haus/api';
import * as React from 'react';
import {
    getTurnJournalPresentation,
    unreadableTurnJournal,
} from '../../features/members/agent-profile/agent-activity-model.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';

const settledJournalPolicy = {
    gcTime: 30 * 60_000,
    refetchOnReconnect: false,
    retry: false,
    staleTime: ({ state }: { state: { data?: AgentExecutionJournalResult | undefined } }) =>
        state.data?.status === 'available' ? Number.POSITIVE_INFINITY : 0,
};

interface TurnJournalInput {
    agentId: string;
    runId: string;
    serverId: string;
}

export function useSettledTurnJournal(input: TurnJournalInput, enabled: boolean) {
    const { runId } = input;
    const { data, isError, isLoading } = hausTrpc.agent.executionJournal.useQuery(input, {
        ...settledJournalPolicy,
        enabled,
    });
    const presentation = React.useMemo(() => {
        if (data) {
            return getTurnJournalPresentation(data, runId);
        }
        return isError ? unreadableTurnJournal : null;
    }, [data, isError, runId]);
    return { isLoading, presentation };
}

export function preloadSettledTurnJournal(
    utils: ReturnType<typeof hausTrpc.useUtils>,
    input: TurnJournalInput
) {
    return utils.agent.executionJournal.prefetch(input, settledJournalPolicy);
}
