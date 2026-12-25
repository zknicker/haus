import { Chip } from '@heroui/react';
import { CancelCircleIcon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { useRelativeNow } from '../../components/time/relative-time.tsx';
import { Icon } from '../../components/ui/icon.tsx';
import type { TurnJournalSnapshot } from '../../hooks/members/turn-journal-relay.ts';
import { useTurnJournal } from '../../hooks/members/use-turn-journal.ts';
import {
    getAgentActivityColor,
    getAgentActivityPhaseLabel,
    type TurnDetailAccess,
    type TurnJournalPresentation,
} from '../members/agent-profile/agent-activity-model.ts';
import {
    type AgentActivityTurn,
    formatActivityTurnHeadline,
    getActivityTurnPhase,
} from '../members/agent-profile/agent-activity-turns.ts';
import { TurnTraceNote } from './turn-trace-blocks.tsx';
import { TraceFailure } from './turn-trace-call-body.tsx';
import { TurnTraceFooter } from './turn-trace-footer.tsx';
import { TurnTraceReveal } from './turn-trace-reveal.tsx';
import { TurnTraceScopeProvider, type TurnTraceWorkspace } from './turn-trace-scope.tsx';
import { TurnTraceScroll } from './turn-trace-scroll.tsx';
import { TurnTraceSteps } from './turn-trace-steps-view.tsx';
import { buildTurnTraceView, type TurnTraceView } from './turn-trace-view.ts';

export function TurnTrace({
    access,
    agentId,
    enabled,
    outcome = null,
    runId,
    serverId,
    turn,
}: {
    access: TurnDetailAccess;
    agentId: string | null;
    enabled: boolean;
    outcome?: AgentActivityTurn | null;
    runId: string | null;
    serverId: string;
    turn: AgentActivityTurn | null;
}) {
    const journal = useRetainedJournal(
        runId,
        useTurnJournal({
            access,
            agentId,
            enabled,
            live: turn?.kind === 'active',
            runId,
            serverId,
        })
    );
    const presentation = journal.presentation;

    if (!runId) {
        return <TurnTraceNote>This message has no available turn identity.</TurnTraceNote>;
    }

    return (
        <TurnTracePresentation
            access={access}
            events={turn?.events}
            isPending={journal.isPending}
            outcome={outcome}
            presentation={presentation}
            refreshError={journal.refreshError}
            summary={turn}
            workspace={agentId ? { agentId, serverId } : null}
        />
    );
}

export function TurnTracePresentation({
    access,
    events,
    isPending,
    outcome = null,
    presentation,
    refreshError = null,
    summary = null,
    workspace = null,
}: {
    access: TurnDetailAccess;
    events?: AgentActivityTurn['events'];
    isPending: boolean;
    outcome?: AgentActivityTurn | null;
    presentation: TurnJournalPresentation | null;
    refreshError?: string | null;
    summary?: AgentActivityTurn | null;
    workspace?: TurnTraceWorkspace | null;
}) {
    const journal =
        access === 'journal' && presentation?.kind === 'available' ? presentation.journal : null;
    const isRunning = journal?.status === 'running' || summary?.kind === 'active';
    const now = useRelativeNow(isRunning ? 1000 : null);
    const view = buildTurnTraceView(journal, events, now);
    const awaitingJournal = access === 'journal' && isPending && !presentation;

    return (
        <div className="@container grid min-w-0 gap-2 text-sm" data-turn-trace>
            {outcome && view.steps.length === 0 && !awaitingJournal ? (
                <TurnTraceOutcome turn={outcome}>
                    <span className="text-muted">{formatActivityTurnHeadline(outcome)}</span>
                </TurnTraceOutcome>
            ) : null}
            <TurnTraceNotice access={access} isPending={isPending} presentation={presentation} />
            {view.error ? <TurnTraceError error={view.error} /> : null}
            <TurnTraceBody journal={journal} outcome={outcome} view={view} workspace={workspace} />
            {refreshError ? <TurnTraceNote>{refreshError}</TurnTraceNote> : null}
        </div>
    );
}

function TurnTraceError({ error }: { error: NonNullable<TurnTraceView['error']> }) {
    return (
        <div className="flex min-w-0 gap-2 px-2 text-sm">
            <span className="flex h-5 shrink-0 items-center">
                <Icon className="text-danger size-3.5" icon={CancelCircleIcon} />
            </span>
            <TraceFailure failure={error} />
        </div>
    );
}

function TurnTraceOutcome({
    children,
    turn,
}: {
    children?: React.ReactNode;
    turn: AgentActivityTurn;
}) {
    const phase = getActivityTurnPhase(turn);
    return (
        <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Chip color={getAgentActivityColor(phase)} size="sm" variant="soft">
                {getAgentActivityPhaseLabel(phase)}
            </Chip>
            {children}
        </div>
    );
}

export function readTurnTraceAxis(view: TurnTraceView) {
    const ends = view.steps.map((step) => step.timing.offsetMs + (step.timing.durationMs ?? 0));
    return Math.max(view.totals.durationMs ?? 0, ...ends);
}

function TurnTraceNotice({
    access,
    isPending,
    presentation,
}: {
    access: TurnDetailAccess;
    isPending: boolean;
    presentation: TurnJournalPresentation | null;
}) {
    if (access === 'summary') {
        return <TurnTraceNote>Execution details are available to owners and admins.</TurnTraceNote>;
    }
    if (isPending && !presentation) {
        return null;
    }
    if (!presentation || presentation.kind === 'available') {
        return null;
    }
    return <TurnTraceNote>{`${presentation.title} — ${presentation.description}`}</TurnTraceNote>;
}

function useRetainedJournal(runId: string | null, snapshot: TurnJournalSnapshot) {
    const [retained, setRetained] = React.useState<{
        runId: string | null;
        snapshot: TurnJournalSnapshot;
    } | null>(null);

    if (snapshot.presentation && retained?.snapshot !== snapshot) {
        setRetained({ runId, snapshot });
    }
    if (!snapshot.presentation && retained?.runId === runId && retained.snapshot.presentation) {
        return retained.snapshot;
    }
    return snapshot;
}

function TurnTraceBody({
    journal,
    outcome,
    view,
    workspace,
}: {
    journal: Parameters<typeof buildTurnTraceView>[0];
    outcome: AgentActivityTurn | null;
    view: TurnTraceView;
    workspace: TurnTraceWorkspace | null;
}) {
    if (view.steps.length === 0) {
        return journal && journal.status !== 'running' && !view.error ? (
            <TurnTraceNote>No activity was recorded for this turn.</TurnTraceNote>
        ) : null;
    }

    return (
        <TurnTraceReveal className="grid min-w-0 gap-2">
            {outcome ? <TurnTraceOutcome turn={outcome} /> : null}
            <TurnTraceScopeProvider scope={{ axisMs: readTurnTraceAxis(view), workspace }}>
                <TurnTraceScroll>
                    <TurnTraceSteps steps={view.steps} />
                </TurnTraceScroll>
            </TurnTraceScopeProvider>
            <TurnTraceFooter totals={view.totals} />
        </TurnTraceReveal>
    );
}
