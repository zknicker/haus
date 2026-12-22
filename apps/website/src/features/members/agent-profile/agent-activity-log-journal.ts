import * as React from 'react';
import { useSettledTurnJournal } from '../../../hooks/members/use-settled-turn-journal.ts';
import { useTurnJournal } from '../../../hooks/members/use-turn-journal.ts';
import { hausTrpc } from '../../../lib/haus-server.tsx';
import type { ActivityLogDay } from './agent-activity-log-entries.ts';
import { useActivityLogStores, useJournalAdmission } from './agent-activity-log-stores.ts';
import type { TurnDetailAccess } from './agent-activity-model.ts';
import type { AgentActivityTurn } from './agent-activity-turns.ts';

export function useArrivalJournal({
    access,
    days,
    serverId,
}: {
    access: TurnDetailAccess;
    days: readonly ActivityLogDay[];
    serverId: string;
}) {
    const entry = days.flatMap((day) => day.entries).at(0);
    const turn = entry?.row.latest;
    return useSettledTurnJournal(
        { agentId: entry?.agent.id ?? '', runId: turn?.runId ?? '', serverId },
        access === 'journal' && turn !== undefined && turn.kind !== 'active'
    );
}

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
}) {
    const { queue } = useActivityLogStores();
    const isLive = turn.kind === 'active';
    const input = { agentId, runId: turn.runId, serverId };
    const utils = hausTrpc.useUtils();
    const isCached = !isLive && utils.agent.executionJournal.getData(input) !== undefined;
    const isAdmitted = useJournalAdmission(turn.runId, isOpen && access === 'journal' && !isCached);

    const settled = useSettledTurnJournal(input, access === 'journal' && !isLive && isAdmitted);
    const live = useTurnJournal({
        access,
        agentId,
        enabled: isLive && isAdmitted,
        live: isOpen,
        runId: turn.runId,
        serverId,
    });

    const { presentation } = isLive ? live : settled;
    const isSettled = presentation !== null;
    React.useEffect(() => {
        if (isSettled) {
            queue.settle(turn.runId);
        }
    }, [isSettled, queue, turn.runId]);
    return presentation;
}
