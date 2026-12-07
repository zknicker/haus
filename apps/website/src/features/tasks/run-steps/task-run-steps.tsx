import type { AgentExecutionOutline } from '@haus/api';
import * as React from 'react';
import type { TaskRun } from '../../../hooks/tasks/task-runs.ts';
import { useTaskRunSteps } from '../../../hooks/tasks/use-task-run-steps.ts';
import { failureReasons } from '../../members/agent-profile/agent-turn-outcome.ts';
import { TurnTraceScopeProvider } from '../../turn-trace/turn-trace-scope.tsx';
import { buildOutlineHeader, type RunStepsHeader } from './run-steps-model.ts';
import { RunSteps } from './run-steps.tsx';

export function TaskRunSteps({
    agentId,
    outline,
    run,
    serverId,
}: {
    agentId: string;
    outline: AgentExecutionOutline | null;
    run: TaskRun;
    serverId: string;
}) {
    const live = run.status === 'running';
    const disclosure = useRunDisclosure(live);
    const kindReason =
        run.status === 'failed' && run.failureKind
            ? (failureReasons[run.failureKind] ?? null)
            : null;
    const failedBeforeAnyStep = run.status === 'failed' && (outline?.steps.length ?? 0) === 0;
    const view = useTaskRunSteps({
        agentId,
        opened: disclosure.opened || failedBeforeAnyStep,
        reason: kindReason,
        run,
        serverId,
    });
    const header: RunStepsHeader | null =
        run.status !== 'running' && outline
            ? buildOutlineHeader(outline, run.status, view?.failure?.reason ?? kindReason)
            : view;
    if (!header || isEmptySettledRun(header)) {
        return null;
    }
    return (
        <TurnTraceScopeProvider scope={{ axisMs: 0, workspace: { agentId, serverId } }}>
            <RunSteps
                activeKey={view?.activeKey ?? null}
                expanded={disclosure.expanded}
                header={header}
                onExpandedChange={disclosure.setExpanded}
                steps={view?.steps ?? null}
            />
        </TurnTraceScopeProvider>
    );
}

function useRunDisclosure(live: boolean) {
    const [state, setState] = React.useState({ expanded: live, live, opened: false });
    if (state.live !== live) {
        setState({ expanded: live, live, opened: state.opened || state.live });
    }
    const setExpanded = React.useCallback(
        (expanded: boolean) =>
            setState((current) => ({ ...current, expanded, opened: current.opened || expanded })),
        []
    );
    const current =
        state.live === live ? state : { expanded: live, opened: state.opened || state.live };
    return { expanded: current.expanded, opened: current.opened, setExpanded };
}

function isEmptySettledRun(header: RunStepsHeader) {
    return header.stepCount === 0 && header.phase === 'completed';
}
