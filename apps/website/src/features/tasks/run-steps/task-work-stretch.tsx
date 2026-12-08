import type { AgentExecutionOutline } from '@haus/api';
import * as React from 'react';
import type { TaskRun } from '../../../hooks/tasks/task-runs.ts';
import { useTaskRunSteps } from '../../../hooks/tasks/use-task-run-steps.ts';
import { failureReasons } from '../../members/agent-profile/agent-turn-outcome.ts';
import { TurnTraceScopeProvider } from '../../turn-trace/turn-trace-scope.tsx';
import { RunSteps } from './run-steps.tsx';
import { isQuietWork, type RunStepsPhase, summarizeOutline } from './work-summary.ts';
import type { WorkWindow } from './work-window.ts';

export function TaskWorkStretchRow({
    agentId,
    className,
    outline,
    run,
    serverId,
    span,
}: {
    agentId: string;
    className: string;
    outline: AgentExecutionOutline | null;
    run: TaskRun;
    serverId: string;
    span: WorkWindow;
}) {
    const disclosure = useOpenedDisclosure(run.status === 'running');
    const phase: RunStepsPhase = span.isLast ? run.status : 'completed';
    const kindReason =
        phase === 'failed' && run.status === 'failed' && run.failureKind
            ? (failureReasons[run.failureKind] ?? null)
            : null;
    const settled = run.status !== 'running' && outline;
    const failedBeforeAnyStep =
        phase === 'failed' &&
        (settled ? summarizeOutline(outline, span, phase).workCount : 0) === 0;
    const view = useTaskRunSteps({
        agentId,
        opened: disclosure.opened || failedBeforeAnyStep,
        reason: kindReason,
        run,
        serverId,
        span,
    });
    const summary = settled
        ? summarizeOutline(outline, span, phase, view?.failure?.reason ?? kindReason)
        : view;
    if (!summary || isQuietWork(summary)) {
        return null;
    }
    return (
        <div className={className} data-task-run-lead={run.runId}>
            <TurnTraceScopeProvider scope={{ axisMs: 0, workspace: { agentId, serverId } }}>
                <RunSteps
                    activeKey={view?.activeKey ?? null}
                    expanded={disclosure.expanded}
                    onExpandedChange={disclosure.setExpanded}
                    steps={view?.steps ?? null}
                    summary={summary}
                />
            </TurnTraceScopeProvider>
        </div>
    );
}

function useOpenedDisclosure(live: boolean) {
    const [state, setState] = React.useState({ expanded: false, opened: live });
    if (live && !state.opened) {
        setState({ ...state, opened: true });
    }
    const setExpanded = React.useCallback(
        (expanded: boolean) =>
            setState((current) => ({ expanded, opened: current.opened || expanded })),
        []
    );
    return { ...state, setExpanded };
}
