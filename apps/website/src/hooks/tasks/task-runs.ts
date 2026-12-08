import type { AgentTurn } from '@haus/api';

export type TaskRun =
    | { readonly runId: string; readonly status: 'running' }
    | {
          readonly endedAt: string;
          readonly failureKind?: string | null;
          readonly runId: string;
          readonly startedAt: string;
          readonly status: AgentTurn['status'];
      };

export function mergeTaskRuns(input: {
    activeRunId: string | null;
    settlingRunId: string | null;
    turns: readonly AgentTurn[];
}) {
    const settled: TaskRun[] = input.turns
        .map((turn) => ({
            endedAt: turn.endedAt,
            failureKind: turn.failureKind,
            runId: turn.runId,
            startedAt: turn.startedAt,
            status: turn.status,
        }))
        .reverse();
    const known = new Set(settled.map((run) => run.runId));
    const live = [input.settlingRunId, input.activeRunId].flatMap((runId, index, all) =>
        runId && !known.has(runId) && all.indexOf(runId) === index
            ? [{ runId, status: 'running' as const }]
            : []
    );
    const runs: TaskRun[] = [...settled, ...live];
    return runs;
}
