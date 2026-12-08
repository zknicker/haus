import type { TaskDetail } from '@haus/api';
import * as React from 'react';
import { useAgentTurns } from '../members/use-agent-turns.ts';
import { mergeTaskRuns } from './task-runs.ts';

export type { TaskRun } from './task-runs.ts';

export function useTaskRuns(task: Pick<TaskDetail, 'activeRunId' | 'agentId' | 'serverId'>) {
    const { activeRunId, agentId, serverId } = task;
    const turns = useAgentTurns(serverId, agentId ?? '');
    const [tracked, setTracked] = React.useState({
        activeRunId,
        settlingRunId: null as string | null,
    });
    if (tracked.activeRunId !== activeRunId) {
        setTracked({ activeRunId, settlingRunId: tracked.activeRunId });
    }
    const { settlingRunId } = tracked;
    return React.useMemo(
        () =>
            agentId ? mergeTaskRuns({ activeRunId, settlingRunId, turns: turns.data ?? [] }) : [],
        [activeRunId, agentId, settlingRunId, turns.data]
    );
}
