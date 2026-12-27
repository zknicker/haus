import { type AgentExecutionOutline, EXECUTION_OUTLINES_MAX_RUNS } from '@haus/api';
import type { ChatMessageLayout } from '../../../hooks/servers/chat-message-layout.ts';
import type { TaskRun } from '../../../hooks/tasks/task-runs.ts';
import { isQuietWork, summarizeOutline } from '../run-steps/work-summary.ts';
import type { WorkWindow } from '../run-steps/work-window.ts';

interface PlacedMessage {
    readonly author: { readonly kind: ChatMessageLayout['author']['kind'] };
    readonly createdAt: string;
    readonly id: string;
    readonly runId: ChatMessageLayout['runId'];
}

export interface TaskWorkStretch {
    readonly key: string;
    readonly run: TaskRun;
    readonly span: WorkWindow;
}

export interface TaskRunPlacement {
    readonly awaitsRepoRunId: string | null;
    readonly beforeMessage: ReadonlyMap<string, readonly TaskWorkStretch[]>;
    readonly failsAgain: ReadonlySet<string>;
    readonly inTurn: ReadonlyMap<string, TaskWorkStretch>;
    readonly outlineRunIds: readonly string[];
    readonly trailing: readonly TaskWorkStretch[];
}

export const emptyTaskRunPlacement: TaskRunPlacement = {
    awaitsRepoRunId: null,
    beforeMessage: new Map(),
    failsAgain: new Set(),
    inTurn: new Map(),
    outlineRunIds: [],
    trailing: [],
};

export function placeTaskRuns(input: {
    hasOlderHistory: boolean;
    messages: readonly PlacedMessage[];
    runs: readonly TaskRun[];
}) {
    const earliest = input.hasOlderHistory ? input.messages[0]?.createdAt : undefined;
    const shown = input.runs.filter(
        (run) => run.status === 'running' || !earliest || run.startedAt >= earliest
    );
    const beforeMessage = new Map<string, TaskWorkStretch[]>();
    const inTurn = new Map<string, TaskWorkStretch>();
    const trailing: TaskWorkStretch[] = [];
    for (const run of shown) {
        const replies = input.messages.filter(
            (message) => message.author.kind === 'agent' && message.runId === run.runId
        );
        for (const [index, reply] of replies.entries()) {
            inTurn.set(reply.id, {
                key: `${run.runId}:${reply.id}`,
                run,
                span: {
                    from: replies[index - 1]?.createdAt ?? null,
                    isLast: false,
                    to: reply.createdAt,
                },
            });
        }
        const from = replies.at(-1)?.createdAt ?? null;
        const last: TaskWorkStretch = {
            key: `${run.runId}:last`,
            run,
            span: { from, isLast: true, to: null },
        };
        const next =
            run.status === 'running'
                ? undefined
                : input.messages.find((message) => message.createdAt > run.endedAt);
        if (next) {
            beforeMessage.set(next.id, [...(beforeMessage.get(next.id) ?? []), last]);
        } else {
            trailing.push(last);
        }
    }
    const latest = input.runs.at(-1);
    const placement: TaskRunPlacement = {
        awaitsRepoRunId:
            latest?.status === 'failed' && latest.failureKind === 'checkout' ? latest.runId : null,
        beforeMessage,
        failsAgain: new Set([...beforeMessage.values(), trailing].flatMap(readFailsAgain)),
        inTurn,
        outlineRunIds: shown
            .flatMap((run) => (run.status === 'running' ? [] : [run.runId]))
            .slice(-EXECUTION_OUTLINES_MAX_RUNS),
        trailing,
    };
    return placement;
}

function readFailsAgain(stretches: readonly TaskWorkStretch[]) {
    return stretches.flatMap(({ run }) => (isStuck(run) ? [run.runId] : [])).slice(0, -1);
}

function isStuck(run: TaskRun) {
    return (
        run.status === 'failed' && ['authentication', 'checkout'].includes(run.failureKind ?? '')
    );
}

export function readTurnBreaks(
    placement: TaskRunPlacement,
    outlines: ReadonlyMap<string, AgentExecutionOutline>
) {
    return [...placement.beforeMessage].flatMap(([messageId, stretches]) =>
        stretches.some((stretch) => mayShowWork(stretch, outlines)) ? [messageId] : []
    );
}

function mayShowWork(
    stretch: TaskWorkStretch,
    outlines: ReadonlyMap<string, AgentExecutionOutline>
) {
    if (stretch.span.from === null || stretch.run.status !== 'completed') {
        return true;
    }
    const outline = outlines.get(stretch.run.runId);
    return Boolean(outline && !isQuietWork(summarizeOutline(outline, stretch.span, 'completed')));
}
