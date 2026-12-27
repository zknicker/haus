import type { AgentExecutionOutline } from '@haus/api';
import * as React from 'react';
import type { TaskRun } from '../../../hooks/tasks/task-runs.ts';
import { useTaskRunSteps } from '../../../hooks/tasks/use-task-run-steps.ts';
import { cn } from '../../../lib/utils.ts';
import { failureReasons, pauseReasons } from '../../members/agent-profile/agent-turn-outcome.ts';
import { TurnTraceScopeProvider } from '../../turn-trace/turn-trace-scope.tsx';
import { FailedRunAlert } from './run-failure-alert.tsx';
import { RunSteps } from './run-steps.tsx';
import { isQuietWork, type RunStepsPhase, summarizeOutline } from './work-summary.ts';
import type { WorkWindow } from './work-window.ts';

export function TaskWorkStretchRow({
    agentId,
    className,
    awaitsRepo = false,
    failsAgain = false,
    outline,
    run,
    serverId,
    span,
    task,
}: {
    agentId: string;
    className: string;
    awaitsRepo?: boolean;
    failsAgain?: boolean;
    outline: AgentExecutionOutline | null;
    run: TaskRun;
    serverId: string;
    span: WorkWindow;
    task: { computerId: string | null; id: string; model: string | null };
}) {
    const disclosure = useOpenedDisclosure(run.status === 'running');
    const [revealing, setRevealing] = React.useState(false);
    const { phase, read, showsWork, summary, view } = useStretchWork({
        agentId,
        opened: disclosure.opened,
        outline,
        run,
        serverId,
        span,
    });
    const failure = failsAgain ? null : failedRun(run, phase);
    return (
        <>
            {showsWork && summary ? (
                <div
                    className={className}
                    data-task-run-lead={run.runId}
                    onFocus={disclosure.warm}
                    onPointerEnter={disclosure.warm}
                >
                    <TurnTraceScopeProvider scope={{ axisMs: 0, workspace: { agentId, serverId } }}>
                        <RunSteps
                            expanded={disclosure.expanded && (read || view !== null)}
                            onExpandedChange={disclosure.setExpanded}
                            revealKey={revealing ? (view?.failure?.step?.key ?? null) : null}
                            steps={view?.steps ?? null}
                            summary={summary}
                        />
                    </TurnTraceScopeProvider>
                </div>
            ) : null}
            {failure ? (
                <div
                    className={cn(className, !read && 'invisible')}
                    data-task-run-failure={run.runId}
                >
                    <FailedRunAlert
                        awaitsRepo={awaitsRepo}
                        failure={summary?.failure ?? null}
                        failureKind={failure.failureKind ?? null}
                        onShowOutput={() => {
                            setRevealing(true);
                            disclosure.setExpanded(true);
                        }}
                        serverId={serverId}
                        task={task}
                    />
                </div>
            ) : null}
        </>
    );
}

function useStretchWork(input: {
    agentId: string;
    opened: boolean;
    outline: AgentExecutionOutline | null;
    run: TaskRun;
    serverId: string;
    span: WorkWindow;
}) {
    const { outline, run, span } = input;
    const phase: RunStepsPhase = span.isLast ? run.status : 'completed';
    const kindReason = failedKindReason(run, phase);
    const settled = run.status !== 'running' && outline;
    const { read, view } = useTaskRunSteps({
        agentId: input.agentId,
        opened: input.opened || phase === 'failed',
        reason: kindReason,
        run,
        serverId: input.serverId,
        span,
    });
    const work = settled
        ? summarizeOutline(outline, span, phase, {
              detail: view?.failure?.detail ?? null,
              reason: view?.failure?.reason ?? kindReason,
          })
        : view;
    const pause = interruptedPause(run, phase);
    const summary = work && pause ? { ...work, pause } : work;
    const showsWork =
        summary !== null &&
        !isQuietWork(summary) &&
        !(phase === 'failed' && summary.workCount === 0);
    return { phase, read, showsWork, summary, view };
}

function failedRun(run: TaskRun, phase: RunStepsPhase) {
    return phase === 'failed' && run.status === 'failed' ? run : null;
}

function failedKindReason(run: TaskRun, phase: RunStepsPhase) {
    const failureKind = failedRun(run, phase)?.failureKind;
    return failureKind ? (failureReasons[failureKind] ?? null) : null;
}

function interruptedPause(run: TaskRun, phase: RunStepsPhase) {
    return phase === 'interrupted' && run.status === 'interrupted' && run.failureKind
        ? pauseReasons[run.failureKind]
        : undefined;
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
    const warm = React.useCallback(
        () => setState((current) => (current.opened ? current : { ...current, opened: true })),
        []
    );
    return { ...state, setExpanded, warm };
}
