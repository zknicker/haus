import * as React from 'react';
import { buildRunStepsView } from '../../features/tasks/run-steps/run-steps-model.ts';
import { sliceJournal, type WorkWindow } from '../../features/tasks/run-steps/work-window.ts';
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
    span: WorkWindow;
}) {
    const { agentId, run, serverId, span } = input;
    const live = run.status === 'running';
    const { presentation } = useTurnJournal({
        access: 'journal',
        agentId,
        enabled: shouldReadRunJournal(input),
        live,
        runId: run.runId,
        serverId,
    });
    const tracksNow = live && span.isLast;
    const now = useTurnTraceNow(tracksNow);
    const view = React.useMemo(() => {
        const journal = presentation?.kind === 'available' ? presentation.journal : null;
        if (!(journal || live)) {
            return null;
        }
        return buildRunStepsView({
            journal: journal ? sliceJournal(journal, span) : null,
            now,
            phase: span.isLast ? run.status : 'completed',
            reason: input.reason,
        });
    }, [input.reason, live, now, presentation, run.status, span]);
    return { read: presentation !== null, view };
}
