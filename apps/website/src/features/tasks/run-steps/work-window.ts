import type {
    AgentExecutionJournal,
    AgentExecutionOutline,
    AgentExecutionOutlineStep,
} from '@haus/api';

export interface WorkWindow {
    readonly from: string | null;
    readonly isLast: boolean;
    readonly to: string | null;
}

export const wholeRun: WorkWindow = { from: null, isLast: true, to: null };

export function sliceJournal(journal: AgentExecutionJournal, span: WorkWindow) {
    const startOf = rootStarts(
        journal.tools.map((tool) => ({
            id: tool.toolCallId,
            parentId: tool.parentToolCallId,
            start: Date.parse(tool.startedAt),
        }))
    );
    const bounds = readBounds(span);
    const { endedAt, error, failure, ...rest } = journal;
    const sliced: AgentExecutionJournal = {
        ...rest,
        ...(journal.reasoning
            ? {
                  reasoning: journal.reasoning.filter((block) =>
                      inside(Date.parse(block.startedAt), bounds)
                  ),
              }
            : {}),
        startedAt: laterOf(journal.startedAt, span.from),
        status: span.isLast ? journal.status : 'completed',
        tools: journal.tools.filter((tool) => inside(startOf(tool.toolCallId), bounds)),
        ...(span.isLast
            ? {
                  ...(endedAt ? { endedAt } : {}),
                  ...(error === undefined ? {} : { error }),
                  ...(failure ? { failure } : {}),
              }
            : span.to
              ? { endedAt: span.to }
              : {}),
    };
    return sliced;
}

export function sliceOutline(outline: AgentExecutionOutline, span: WorkWindow) {
    const origin = Date.parse(outline.startedAt);
    const startOf = rootStarts(
        outline.steps.map((step) => ({
            id: step.id,
            parentId: step.parentId,
            start: origin + step.startOffsetMs,
        }))
    );
    const bounds = readBounds(span);
    const steps: AgentExecutionOutlineStep[] = outline.steps.filter((step) =>
        inside(startOf(step.id), bounds)
    );
    const runEnd = origin + outline.durationMs;
    const start = Math.max(origin, bounds.from ?? origin);
    const end = Math.max(start, Math.min(runEnd, bounds.to ?? runEnd));
    return { durationMs: end - start, steps };
}

function rootStarts(items: readonly { id: string; parentId: string | undefined; start: number }[]) {
    const byId = new Map(items.map((item) => [item.id, item]));
    return (id: string) => {
        let item = byId.get(id);
        const seen = new Set<string>();
        while (item?.parentId && byId.has(item.parentId) && !seen.has(item.parentId)) {
            seen.add(item.id);
            item = byId.get(item.parentId);
        }
        return item?.start ?? Number.NaN;
    };
}

function readBounds(span: WorkWindow) {
    return {
        from: span.from ? Date.parse(span.from) : null,
        to: span.to ? Date.parse(span.to) : null,
    };
}

function inside(time: number, bounds: { from: number | null; to: number | null }) {
    if (Number.isNaN(time)) {
        return bounds.from === null;
    }
    return (
        (bounds.from === null || time >= bounds.from) && (bounds.to === null || time < bounds.to)
    );
}

function laterOf(startedAt: string, from: string | null) {
    return from && Date.parse(from) > Date.parse(startedAt) ? from : startedAt;
}
