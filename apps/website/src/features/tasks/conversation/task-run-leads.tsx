import type { AgentExecutionOutline } from '@haus/api';
import * as React from 'react';
import { cn } from '../../../lib/utils.ts';
import type { TranscriptTurnEntry } from '../../chats/chat-transcript-model.ts';
import type { TranscriptRenderRow } from '../../chats/chat-transcript-row-model.ts';
import { transcriptTurnGeometry } from '../../chats/chat-transcript-turn-geometry.ts';
import { TaskWorkStretchRow } from '../run-steps/task-work-stretch.tsx';
import type { TaskRunPlacement, TaskWorkStretch } from './task-run-placement.ts';

export interface TaskRunTranscript {
    readonly agentId: string;
    readonly outlines: ReadonlyMap<string, AgentExecutionOutline>;
    readonly placement: TaskRunPlacement;
    readonly serverId: string;
    readonly task: {
        readonly computerId: string | null;
        readonly id: string;
        readonly model: string | null;
    };
    readonly turnBreaks: ReadonlySet<string>;
}

const TaskRunTranscriptContext = React.createContext<TaskRunTranscript | null>(null);

export const TaskRunTranscriptProvider = TaskRunTranscriptContext.Provider;

export function renderTaskTurnLead(entry: TranscriptTurnEntry, turn: { continues: boolean }) {
    const first = entry.items[0];
    return entry.participant === 'agent' && first?.kind === 'row' ? (
        <TaskTurnWorkLead continues={turn.continues} messageId={first.row.id} />
    ) : null;
}

export function renderTaskRowLead(row: TranscriptRenderRow) {
    if (row.kind !== 'entry') {
        return null;
    }
    const items = row.entry.kind === 'turn' ? row.entry.items : [row.entry.item];
    const messageIds = items.flatMap((item) => (item.kind === 'row' ? [item.row.id] : []));
    return <TaskRowWorkLead messageIds={messageIds} />;
}

export function TaskTrailingRuns() {
    const transcript = React.use(TaskRunTranscriptContext);
    return transcript ? <WorkColumn stretches={transcript.placement.trailing} /> : null;
}

function TaskTurnWorkLead({ continues, messageId }: { continues: boolean; messageId: string }) {
    const transcript = React.use(TaskRunTranscriptContext);
    const stretch = transcript?.placement.inTurn.get(messageId);
    if (!(transcript && stretch)) {
        return null;
    }
    return (
        <WorkBlock
            className={cn(transcriptTurnGeometry.lead, 'pb-6', continues && 'pt-5')}
            stretch={stretch}
            transcript={transcript}
        />
    );
}

function TaskRowWorkLead({ messageIds }: { messageIds: readonly string[] }) {
    const transcript = React.use(TaskRunTranscriptContext);
    const stretches = messageIds.flatMap((id) => transcript?.placement.beforeMessage.get(id) ?? []);
    return <WorkColumn stretches={stretches} />;
}

function WorkColumn({ stretches }: { stretches: readonly TaskWorkStretch[] }) {
    const transcript = React.use(TaskRunTranscriptContext);
    if (!transcript || stretches.length === 0) {
        return null;
    }
    return (
        <div
            className={`${transcriptTurnGeometry.turn} gap-6 empty:hidden`}
            data-bubble-tone="prose"
            data-side="start"
        >
            {stretches.map((stretch) => (
                <WorkBlock
                    className={transcriptTurnGeometry.lead}
                    key={stretch.key}
                    stretch={stretch}
                    transcript={transcript}
                />
            ))}
        </div>
    );
}

function WorkBlock({
    className,
    stretch,
    transcript,
}: {
    className: string;
    stretch: TaskWorkStretch;
    transcript: TaskRunTranscript;
}) {
    return (
        <TaskWorkStretchRow
            agentId={transcript.agentId}
            className={className}
            awaitsRepo={transcript.placement.awaitsRepoRunId === stretch.run.runId}
            failsAgain={transcript.placement.failsAgain.has(stretch.run.runId)}
            outline={transcript.outlines.get(stretch.run.runId) ?? null}
            run={stretch.run}
            serverId={transcript.serverId}
            span={stretch.span}
            task={transcript.task}
        />
    );
}
