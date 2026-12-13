import { formatFoldLabel } from './turn-trace-fold-label.ts';
import type { TurnTraceEntry } from './turn-trace-model.ts';
import type {
    TurnTraceCallStep,
    TurnTraceFoldStep,
    TurnTraceHausStep,
    TurnTraceStep,
    TurnTraceSubagentStep,
    TurnTraceThoughtStep,
} from './turn-trace-step-types.ts';
import {
    assignLanes,
    readTiming,
    spanTimings,
    type TraceClock,
    type TurnTraceTiming,
} from './turn-trace-timing.ts';
import type { TurnTraceStatus, TurnTraceTool } from './turn-trace-tool-model.ts';

export function buildTraceSteps(entries: readonly TurnTraceEntry[], clock: TraceClock) {
    const flat = toFlatSteps(entries, clock);
    const hasWork = flat.some(
        (step) => (step.kind === 'call' && !step.tool.isBookkeeping) || step.kind === 'subagent'
    );
    const bookkeeping = hasWork
        ? flat.filter((step): step is TurnTraceCallStep => isBookkeeping(step))
        : [];
    const lifted = new Set<TurnTraceStep>(bookkeeping);
    const steps: TurnTraceStep[] = [];

    for (const step of flat) {
        if (lifted.has(step)) {
            if (step === bookkeeping[0]) {
                steps.push(bookkeeping.length === 1 ? step : toHausStep(bookkeeping));
            }
            continue;
        }
        const previous = steps.at(-1);
        if (step.kind === 'call' && previous && !lifted.has(previous) && canFold(previous, step)) {
            steps[steps.length - 1] = toFoldStep([...membersOf(previous), step]);
            continue;
        }
        steps.push(step);
    }

    return withLanes(steps);
}

function toFlatSteps(entries: readonly TurnTraceEntry[], clock: TraceClock) {
    const steps: TurnTraceStep[] = [];
    let pending: PendingThought | null = null;

    for (const entry of entries) {
        const titles = entry.kind === 'reasoning' ? readThoughtTitles(entry.reasoning.text) : null;
        if (entry.kind === 'reasoning' && titles) {
            pending = extendThought(pending, entry, titles);
            continue;
        }
        if (pending) {
            steps.push(toThoughtStep(pending, clock));
            pending = null;
        }
        steps.push(toStep(entry, clock));
    }
    const tail = pending as PendingThought | null;
    if (tail) {
        steps.push(toThoughtStep(tail, clock));
    }
    return steps;
}

function extendThought(
    pending: PendingThought | null,
    entry: ReasoningEntry,
    titles: readonly string[]
) {
    return {
        first: pending?.first ?? entry,
        last: entry,
        titles: [...(pending?.titles ?? []), ...titles],
    } satisfies PendingThought;
}

function toThoughtStep(pending: PendingThought, clock: TraceClock) {
    const { first, last, titles } = pending;
    const timing = readTiming(
        first.reasoning.startedAt,
        last.reasoning.endedAt,
        last.isStreaming,
        clock
    );
    return {
        ...base(`thought:${first.key}`, timing),
        isStreaming: last.isStreaming,
        kind: 'thought',
        thoughts: titles,
    } satisfies TurnTraceThoughtStep;
}

type ReasoningEntry = Extract<TurnTraceEntry, { kind: 'reasoning' }>;

interface PendingThought {
    readonly first: ReasoningEntry;
    readonly last: ReasoningEntry;
    readonly titles: readonly string[];
}

function toStep(entry: TurnTraceEntry, clock: TraceClock) {
    if (entry.kind === 'event') {
        const timing = readTiming(entry.at, entry.at, false, clock);
        return {
            ...base(entry.key, timing),
            event: entry.event,
            kind: 'event',
        } satisfies TurnTraceStep;
    }
    if (entry.kind === 'reasoning') {
        const { reasoning } = entry;
        const timing = readTiming(reasoning.startedAt, reasoning.endedAt, entry.isStreaming, clock);
        return {
            ...base(entry.key, timing),
            isStreaming: entry.isStreaming,
            kind: 'reasoning',
            reasoning,
        } satisfies TurnTraceStep;
    }
    return toToolStep(entry.tool, clock);
}

function toToolStep(tool: TurnTraceTool, clock: TraceClock) {
    const { source } = tool;
    const startedAt = source.subagent?.startedAt ?? source.startedAt;
    const endedAt = source.subagent?.endedAt ?? source.endedAt;
    const timing = readTiming(startedAt, endedAt, tool.status === 'running', clock);
    const common = {
        ...base(`tool:${source.toolCallId}`, timing),
        label: tool.label,
        status: tool.status,
        tool,
    };
    if (tool.kind !== 'subagent') {
        return { ...common, kind: 'call' } satisfies TurnTraceCallStep | TurnTraceSubagentStep;
    }
    const children = tool.children.map((child) => ({
        at: child.source.startedAt,
        key: `tool:${child.source.toolCallId}`,
        kind: 'tool' as const,
        tool: child,
    }));
    return { ...common, children: buildTraceSteps(children, clock), kind: 'subagent' } satisfies
        | TurnTraceCallStep
        | TurnTraceSubagentStep;
}

function isBookkeeping(step: TurnTraceStep): step is TurnTraceCallStep {
    return (
        step.kind === 'call' &&
        step.tool.isBookkeeping &&
        (step.status === 'completed' || step.status === 'running')
    );
}

function canFold(previous: TurnTraceStep, next: TurnTraceCallStep) {
    if (!isFoldable(next)) {
        return false;
    }
    if (previous.kind === 'fold') {
        return previous.toolKind === next.tool.kind;
    }
    return (
        previous.kind === 'call' && isFoldable(previous) && previous.tool.kind === next.tool.kind
    );
}

function isFoldable(step: TurnTraceCallStep) {
    const settled = step.status === 'completed' || step.status === 'running';
    return settled && step.tool.scriptLines <= 1;
}

function membersOf(step: TurnTraceStep) {
    if (step.kind === 'fold') {
        return [...step.members] satisfies TurnTraceCallStep[];
    }
    return (step.kind === 'call' ? [step] : []) satisfies TurnTraceCallStep[];
}

function toFoldStep(members: readonly TurnTraceCallStep[]) {
    const [first] = members as [TurnTraceCallStep, ...TurnTraceCallStep[]];
    const status = rollupStatus(members);
    const labels = formatFoldLabel(
        first.tool.kind,
        members.map((member) => member.tool)
    );
    const lanes = assignLanes(members.map((member) => member.timing));
    return {
        ...base(first.key, spanTimings(members.map((member) => member.timing))),
        isParallel: lanes.every((lane) => lane !== null),
        kind: 'fold',
        label: status === 'running' ? labels.present : labels.past,
        members: members.map((member, index) => ({ ...member, parallel: lanes[index] ?? null })),
        status,
        toolKind: first.tool.kind,
    } satisfies TurnTraceFoldStep;
}

function toHausStep(members: readonly TurnTraceCallStep[]) {
    const [first] = members as [TurnTraceCallStep, ...TurnTraceCallStep[]];
    return {
        ...base(first.key, sumTimings(members.map((member) => member.timing))),
        kind: 'haus',
        label: 'Haus bookkeeping',
        members,
        status: rollupStatus(members),
    } satisfies TurnTraceHausStep;
}

function rollupStatus(members: readonly { status: TurnTraceStatus }[]) {
    return (
        members.some((member) => member.status === 'running') ? 'running' : 'completed'
    ) satisfies TurnTraceStatus;
}

function sumTimings(timings: readonly TurnTraceTiming[]) {
    const total = timings.reduce((sum, timing) => sum + (timing.durationMs ?? 0), 0);
    return {
        durationMs: total > 0 ? total : null,
        isRunning: timings.some((timing) => timing.isRunning),
        offsetMs: timings[0]?.offsetMs ?? 0,
    } satisfies TurnTraceTiming;
}

function withLanes(steps: TurnTraceStep[]) {
    const lanes = assignLanes(
        steps.map((step) =>
            (step.kind === 'call' && !step.tool.isBookkeeping) ||
            step.kind === 'fold' ||
            step.kind === 'subagent'
                ? step.timing
                : null
        )
    );
    return steps.map((step, index) => ({ ...step, parallel: lanes[index] ?? null }));
}

function base(key: string, timing: TurnTraceTiming) {
    return { key, parallel: null, timing };
}

const titleLine = /^\*\*([^*\n]+)\*\*$/u;

export function readThoughtTitles(text: string) {
    const lines = text
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0);
    const titles = lines.map((line) => titleLine.exec(line)?.[1]?.trim() ?? null);
    return titles.length > 0 && titles.every((title) => title) ? (titles as string[]) : null;
}
