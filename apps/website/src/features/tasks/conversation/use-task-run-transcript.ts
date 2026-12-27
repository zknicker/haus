import * as React from 'react';
import type { ChatMessageLayout } from '../../../hooks/servers/chat-message-layout.ts';
import { useTaskRunOutlines } from '../../../hooks/tasks/use-task-run-outlines.ts';
import { useTaskRuns } from '../../../hooks/tasks/use-task-runs.ts';
import { useReadsLanded } from '../../../lib/use-reads-landed.ts';
import type { TaskRunTranscript } from './task-run-leads.tsx';
import { placeTaskRuns, readTurnBreaks } from './task-run-placement.ts';

export function useTaskRunTranscript(input: {
    activeRunId: string | null;
    agentId: string | null;
    computerId: string | null;
    hasOlderHistory: boolean;
    isLoadingMessages: boolean;
    messages: readonly ChatMessageLayout[] | undefined;
    model: string | null;
    serverId: string;
    taskId: string;
}) {
    const { activeRunId, agentId, computerId, hasOlderHistory, messages, model, serverId, taskId } =
        input;
    const { runs, ...turnsRead } = useTaskRuns({ activeRunId, agentId, serverId });
    const placement = React.useMemo(
        () => placeTaskRuns({ hasOlderHistory, messages: messages ?? [], runs }),
        [hasOlderHistory, messages, runs]
    );
    const { outlines, ...outlinesRead } = useTaskRunOutlines({
        agentId,
        enabled: Boolean(messages),
        runIds: placement.outlineRunIds,
        serverId,
    });
    const landed = useReadsLanded({ isLoading: input.isLoadingMessages }, turnsRead, outlinesRead);
    const turnBreaks = useStableIdSet(readTurnBreaks(placement, outlines));
    const transcript = React.useMemo(() => {
        const next: TaskRunTranscript | null = agentId
            ? {
                  agentId,
                  outlines,
                  placement,
                  serverId,
                  task: { computerId, id: taskId, model },
                  turnBreaks,
              }
            : null;
        return next;
    }, [agentId, computerId, model, outlines, placement, serverId, taskId, turnBreaks]);
    return { historyLoaded: landed && Boolean(messages), isPending: !landed, transcript };
}

function useStableIdSet(ids: Iterable<string>) {
    const next = new Set(ids);
    const [held, setHeld] = React.useState<ReadonlySet<string>>(next);
    if (held.size === next.size && [...next].every((id) => held.has(id))) {
        return held;
    }
    setHeld(next);
    return next;
}
