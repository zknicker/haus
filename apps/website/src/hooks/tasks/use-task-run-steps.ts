import * as React from 'react';
import { useRelativeNow } from '../../components/time/relative-time.tsx';
import { buildRunStepsView } from '../../features/tasks/run-steps/run-steps-model.ts';
import { sliceJournal, type WorkWindow } from '../../features/tasks/run-steps/work-window.ts';
import { useSettledTurnJournal } from '../members/use-settled-turn-journal.ts';
import { useTurnJournal } from '../members/use-turn-journal.ts';
import type { TaskRun } from './task-runs.ts';

const unread = { presentation: null };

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
    const reads = shouldReadRunJournal(input);
    const [followed] = React.useState(live);
    const relayed = useTurnJournal({
        access: 'journal',
        agentId,
        enabled: reads && followed,
        live,
        runId: run.runId,
        serverId,
    });
    const settled = useSettledTurnJournal(
        { agentId, runId: run.runId, serverId },
        reads && !followed
    );
    const { presentation } = followed ? relayed : reads ? settled : unread;
    const tracksNow = live && span.isLast;
    const now = useRelativeNow(tracksNow ? 1000 : null);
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
