import * as React from 'react';
import type { ChatMessageLayout } from '../../../hooks/servers/chat-message-layout.ts';
import { useTaskRunOutlines } from '../../../hooks/tasks/use-task-run-outlines.ts';
import { useTaskRuns } from '../../../hooks/tasks/use-task-runs.ts';
import type { TaskRunTranscript } from './task-run-leads.tsx';
import { placeTaskRuns, readTurnBreaks } from './task-run-placement.ts';

export function useTaskRunTranscript(input: {
    activeRunId: string | null;
    agentId: string | null;
    hasOlderHistory: boolean;
    messages: readonly ChatMessageLayout[] | undefined;
    serverId: string;
}) {
    const { activeRunId, agentId, hasOlderHistory, messages, serverId } = input;
    const runs = useTaskRuns({ activeRunId, agentId, serverId });
    const placement = React.useMemo(
        () => placeTaskRuns({ hasOlderHistory, messages: messages ?? [], runs }),
        [hasOlderHistory, messages, runs]
    );
    const outlines = useTaskRunOutlines({
        agentId,
        enabled: Boolean(messages),
        runIds: placement.outlineRunIds,
        serverId,
    });
    const turnBreaks = useStableIdSet(readTurnBreaks(placement, outlines));
    return React.useMemo(() => {
        const transcript: TaskRunTranscript | null = agentId
            ? { agentId, outlines, placement, serverId, turnBreaks }
            : null;
        return transcript;
    }, [agentId, outlines, placement, serverId, turnBreaks]);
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
