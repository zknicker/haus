import type { TaskDetail } from '@haus/api';
import * as React from 'react';
import { useAgentTurns } from '../members/use-agent-turns.ts';
import { mergeTaskRuns } from './task-runs.ts';

export type { TaskRun } from './task-runs.ts';

export function useTaskRuns(task: Pick<TaskDetail, 'activeRunId' | 'agentId' | 'serverId'>) {
    const { activeRunId, agentId, serverId } = task;
    const { data: turns, isLoading } = useAgentTurns(serverId, agentId ?? '');
    const [tracked, setTracked] = React.useState({
        activeRunId,
        settlingRunId: null as string | null,
    });
    if (tracked.activeRunId !== activeRunId) {
        setTracked({ activeRunId, settlingRunId: tracked.activeRunId });
    }
    const { settlingRunId } = tracked;
    const runs = React.useMemo(
        () => (agentId ? mergeTaskRuns({ activeRunId, settlingRunId, turns: turns ?? [] }) : []),
        [activeRunId, agentId, settlingRunId, turns]
    );
    return { isLoading, runs };
}
