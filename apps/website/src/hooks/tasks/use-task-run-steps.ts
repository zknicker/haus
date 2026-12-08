import * as React from 'react';
import { buildRunStepsView } from '../../features/tasks/run-steps/run-steps-model.ts';
import { useTurnTraceNow } from '../../features/turn-trace/use-turn-trace-now.ts';
import { useTurnJournal } from '../members/use-turn-journal.ts';
import type { TaskRun } from './task-runs.ts';

export function shouldReadRunJournal(input: { opened: boolean; run: TaskRun }) {
    return input.run.status === 'running' || input.opened;
}

export function useTaskRunSteps(input: {
    agentId: string;
    opened: boolean;
    reason: string | null;
    run: TaskRun;
    serverId: string;
}) {
    const { agentId, run, serverId } = input;
    const live = run.status === 'running';
    const { presentation } = useTurnJournal({
        access: 'journal',
        agentId,
        enabled: shouldReadRunJournal(input),
        live,
        runId: run.runId,
        serverId,
    });
    const now = useTurnTraceNow(live);
    return React.useMemo(() => {
        const journal = presentation?.kind === 'available' ? presentation.journal : null;
        if (!(journal || live)) {
            return null;
        }
        return buildRunStepsView({ journal, now, phase: run.status, reason: input.reason });
    }, [input.reason, live, now, presentation, run.status]);
}
