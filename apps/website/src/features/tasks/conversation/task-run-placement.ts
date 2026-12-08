import { EXECUTION_OUTLINES_MAX_RUNS } from '@haus/api';
import type { ChatMessageLayout } from '../../../hooks/servers/chat-message-layout.ts';
import type { TaskRun } from '../../../hooks/tasks/task-runs.ts';

interface PlacedMessage {
    readonly author: { readonly kind: ChatMessageLayout['author']['kind'] };
    readonly createdAt: string;
    readonly id: string;
    readonly runId: ChatMessageLayout['runId'];
}

export interface TaskRunPlacement {
    readonly anchoredRunIds: ReadonlySet<string>;
    readonly beforeMessage: ReadonlyMap<string, readonly TaskRun[]>;
    readonly outlineRunIds: readonly string[];
    readonly runsById: ReadonlyMap<string, TaskRun>;
    readonly trailing: readonly TaskRun[];
}

export const emptyTaskRunPlacement: TaskRunPlacement = {
    anchoredRunIds: new Set(),
    beforeMessage: new Map(),
    outlineRunIds: [],
    runsById: new Map(),
    trailing: [],
};

export function placeTaskRuns(input: {
    hasOlderHistory: boolean;
    messages: readonly PlacedMessage[];
    runs: readonly TaskRun[];
}) {
    const answered = new Set(
        input.messages.flatMap((message) =>
            message.author.kind === 'agent' && message.runId ? [message.runId] : []
        )
    );
    const earliest = input.hasOlderHistory ? input.messages[0]?.createdAt : undefined;
    const shown = input.runs.filter(
        (run) => run.status === 'running' || !earliest || run.startedAt >= earliest
    );
    const beforeMessage = new Map<string, TaskRun[]>();
    const trailing: TaskRun[] = [];
    for (const run of shown) {
        if (answered.has(run.runId)) {
            continue;
        }
        const next =
            run.status === 'running'
                ? undefined
                : input.messages.find((message) => message.createdAt > run.startedAt);
        if (next) {
            beforeMessage.set(next.id, [...(beforeMessage.get(next.id) ?? []), run]);
        } else {
            trailing.push(run);
        }
    }
    const placement: TaskRunPlacement = {
        anchoredRunIds: new Set(
            shown.flatMap((run) => (answered.has(run.runId) ? [run.runId] : []))
        ),
        beforeMessage,
        outlineRunIds: shown
            .flatMap((run) => (run.status === 'running' ? [] : [run.runId]))
            .slice(-EXECUTION_OUTLINES_MAX_RUNS),
        runsById: new Map(shown.map((run) => [run.runId, run])),
        trailing,
    };
    return placement;
}
