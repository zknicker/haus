import type { AgentExecutionOutline } from '@haus/api';
import * as React from 'react';
import type { TaskRun } from '../../../hooks/tasks/task-runs.ts';
import { getItemRunId, type TranscriptTurnEntry } from '../../chats/chat-transcript-model.ts';
import type { TranscriptRenderRow } from '../../chats/chat-transcript-row-model.ts';
import { transcriptTurnGeometry } from '../../chats/chat-transcript-turn-geometry.ts';
import { TaskRunSteps } from '../run-steps/task-run-steps.tsx';
import { emptyTaskRunPlacement, type TaskRunPlacement } from './task-run-placement.ts';

export interface TaskRunTranscript {
    readonly agentId: string;
    readonly outlines: ReadonlyMap<string, AgentExecutionOutline>;
    readonly placement: TaskRunPlacement;
    readonly serverId: string;
    readonly turnBreaks: ReadonlySet<string>;
}

const TaskRunTranscriptContext = React.createContext<TaskRunTranscript | null>(null);

export const TaskRunTranscriptProvider = TaskRunTranscriptContext.Provider;

export function renderTaskTurnLead(entry: TranscriptTurnEntry) {
    const first = entry.items[0];
    const runId = entry.participant === 'agent' && first ? getItemRunId(first) : null;
    return runId && entry.id === `turn:${runId}` ? <TaskTurnRunLead runId={runId} /> : null;
}

export function renderTaskRowLead(row: TranscriptRenderRow) {
    if (row.kind !== 'entry') {
        return null;
    }
    const items = row.entry.kind === 'turn' ? row.entry.items : [row.entry.item];
    const messageIds = items.flatMap((item) => (item.kind === 'row' ? [item.row.id] : []));
    return <TaskRowRunLead messageIds={messageIds} />;
}

export function TaskTrailingRuns() {
    const transcript = React.use(TaskRunTranscriptContext);
    return transcript ? <RunColumn runs={transcript.placement.trailing} /> : null;
}

function TaskTurnRunLead({ runId }: { runId: string }) {
    const transcript = React.use(TaskRunTranscriptContext);
    const placement = transcript?.placement ?? emptyTaskRunPlacement;
    const run = placement.anchoredRunIds.has(runId) ? placement.runsById.get(runId) : undefined;
    if (!(transcript && run)) {
        return null;
    }
    return (
        <div className={`${transcriptTurnGeometry.lead} pb-1`} data-task-run-lead={runId}>
            <RunBlock run={run} transcript={transcript} />
        </div>
    );
}

function TaskRowRunLead({ messageIds }: { messageIds: readonly string[] }) {
    const transcript = React.use(TaskRunTranscriptContext);
    const runs = messageIds.flatMap((id) => transcript?.placement.beforeMessage.get(id) ?? []);
    return <RunColumn runs={runs} />;
}

function RunColumn({ runs }: { runs: readonly TaskRun[] }) {
    const transcript = React.use(TaskRunTranscriptContext);
    if (!transcript || runs.length === 0) {
        return null;
    }
    return (
        <div className={transcriptTurnGeometry.turn} data-bubble-tone="prose" data-side="start">
            {runs.map((run) => (
                <div
                    className={transcriptTurnGeometry.lead}
                    data-task-run-lead={run.runId}
                    key={run.runId}
                >
                    <RunBlock run={run} transcript={transcript} />
                </div>
            ))}
        </div>
    );
}

function RunBlock({ run, transcript }: { run: TaskRun; transcript: TaskRunTranscript }) {
    return (
        <TaskRunSteps
            agentId={transcript.agentId}
            outline={transcript.outlines.get(run.runId) ?? null}
            run={run}
            serverId={transcript.serverId}
        />
    );
}
