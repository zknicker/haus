import * as React from 'react';
import { useTurnJournal } from '../../../hooks/members/use-turn-journal.ts';
import { hausTrpc } from '../../../lib/haus-server.tsx';
import { useActivityLogStores, useJournalAdmission } from './agent-activity-log-stores.ts';
import {
    getTurnJournalPresentation,
    type TurnDetailAccess,
    type TurnJournalPresentation,
    unreadableTurnJournal,
} from './agent-activity-model.ts';
import type { AgentActivityTurn } from './agent-activity-turns.ts';

const settledJournalGcMs = 30 * 60_000;

export function useLogTurnJournal({
    access,
    agentId,
    isOpen,
    serverId,
    turn,
}: {
    access: TurnDetailAccess;
    agentId: string;
    isOpen: boolean;
    serverId: string;
    turn: AgentActivityTurn;
}): TurnJournalPresentation | null {
    const { queue } = useActivityLogStores();
    const isLive = turn.kind === 'active';
    const input = { agentId, runId: turn.runId, serverId };
    const utils = hausTrpc.useUtils();
    const isCached = !isLive && utils.agent.executionJournal.getData(input) !== undefined;
    const isAdmitted = useJournalAdmission(turn.runId, isOpen && access === 'journal' && !isCached);

    const settled = hausTrpc.agent.executionJournal.useQuery(input, {
        enabled: access === 'journal' && !isLive && isAdmitted,
        gcTime: settledJournalGcMs,
        refetchOnReconnect: false,
        retry: false,
        staleTime: (query) =>
            query.state.data?.status === 'available' ? Number.POSITIVE_INFINITY : 0,
    });
    const live = useTurnJournal({
        access,
        agentId,
        enabled: isLive && isAdmitted,
        live: isOpen,
        runId: turn.runId,
        serverId,
    });

    const presentation = isLive
        ? live.presentation
        : settled.data
          ? getTurnJournalPresentation(settled.data, turn.runId)
          : settled.isError
            ? unreadableTurnJournal
            : null;
    const isSettled = presentation !== null;
    React.useEffect(() => {
        if (isSettled) {
            queue.settle(turn.runId);
        }
    }, [isSettled, queue, turn.runId]);
    return presentation;
}
