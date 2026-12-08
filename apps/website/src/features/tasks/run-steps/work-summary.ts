import type { AgentExecutionOutline, ExecutionToolKind } from '@haus/api';
import { formatTraceDuration } from '../../turn-trace/turn-trace-duration.ts';
import { sliceOutline, type WorkWindow } from './work-window.ts';

export type RunStepsPhase = 'completed' | 'failed' | 'interrupted' | 'running';

export type WorkCountKey = 'command' | 'edit' | 'read' | 'search' | 'subagent' | 'tool' | 'web';

export type WorkCounts = Readonly<Partial<Record<WorkCountKey, number>>>;

export interface RunFailure {
    readonly reason: string | null;
    readonly step: { readonly key: string; readonly label: string } | null;
}

export interface WorkSummary {
    readonly counts: WorkCounts;
    readonly durationLabel: string | null;
    readonly failure: RunFailure | null;
    readonly failedStep: string | null;
    readonly liveLabel: string | null;
    readonly phase: RunStepsPhase;
    readonly workCount: number;
}

export interface WorkLine {
    readonly failed: boolean;
    readonly note: string | null;
    readonly noteTone: 'danger' | 'muted';
    readonly text: string;
}

export function summarizeOutline(
    outline: AgentExecutionOutline,
    span: WorkWindow,
    phase: RunStepsPhase,
    reason: string | null = null
) {
    const { durationMs, steps } = sliceOutline(outline, span);
    const top = steps.filter((step) => step.depth === 0 && step.kind !== 'bookkeeping');
    const counts = top.reduce<WorkCounts>((current, step) => {
        const key =
            step.kind === 'subagent'
                ? 'subagent'
                : step.toolKind
                  ? countKeyOf(step.toolKind)
                  : null;
        return key ? addCount(current, key) : current;
    }, {});
    const failed = top.filter((step) => step.status === 'failed').at(-1);
    const summary: WorkSummary = {
        counts,
        durationLabel: formatTraceDuration(durationMs),
        failedStep: phase === 'failed' ? null : (failed?.label ?? null),
        failure:
            phase === 'failed'
                ? {
                      reason,
                      step: failed?.label ? { key: failed.id, label: failed.label } : null,
                  }
                : null,
        liveLabel: null,
        phase,
        workCount: top.length,
    };
    return summary;
}

export function describeWork(summary: WorkSummary) {
    const counts = readCountsLabel(summary.counts);
    const line = (text: string, note: string | null, noteTone: WorkLine['noteTone'] = 'muted') =>
        ({ failed: false, note, noteTone, text }) satisfies WorkLine;
    switch (summary.phase) {
        case 'running':
            return line(summary.liveLabel ? `${summary.liveLabel}…` : 'Working', counts);
        case 'failed': {
            const lead = summary.failure?.step
                ? `Failed at ${summary.failure.step.label}`
                : 'Failed';
            const reason = summary.failure?.reason;
            return { ...line(reason ? `${lead} · ${reason}` : lead, counts), failed: true };
        }
        case 'interrupted':
            return line('Stopped', counts);
        default:
            return summary.failedStep
                ? line(counts ?? workedFor(summary), `${summary.failedStep} failed`, 'danger')
                : line(counts ?? workedFor(summary), null);
    }
}

export function isQuietWork(summary: WorkSummary) {
    return summary.workCount === 0 && summary.phase === 'completed';
}

export function readCountsLabel(counts: WorkCounts) {
    const parts = countOrder.flatMap((key) => {
        const count = counts[key] ?? 0;
        return count > 0 ? [countPhrases[key](count)] : [];
    });
    const label = parts.join(', ');
    return label ? `${label.charAt(0).toUpperCase()}${label.slice(1)}` : null;
}

export function countKeyOf(kind: ExecutionToolKind) {
    const key: WorkCountKey | null = countKeys[kind];
    return key;
}

export function addCount(counts: WorkCounts, key: WorkCountKey, count = 1) {
    const next: WorkCounts = { ...counts, [key]: (counts[key] ?? 0) + count };
    return next;
}

function workedFor(summary: WorkSummary) {
    return summary.durationLabel ? `Worked for ${summary.durationLabel}` : 'Worked';
}

const countKeys: Readonly<Record<ExecutionToolKind, WorkCountKey | null>> = {
    compaction: null,
    'file-change': 'edit',
    'file-edit': 'edit',
    'file-read': 'read',
    'file-write': 'edit',
    generic: 'tool',
    image: 'tool',
    mcp: 'tool',
    message: null,
    search: 'search',
    shell: 'command',
    subagent: 'subagent',
    web: 'web',
};

const countOrder: readonly WorkCountKey[] = [
    'read',
    'search',
    'edit',
    'command',
    'web',
    'subagent',
    'tool',
];

const countPhrases: Readonly<Record<WorkCountKey, (count: number) => string>> = {
    command: (count) => `ran ${plural(count, 'command')}`,
    edit: (count) => `edited ${plural(count, 'file')}`,
    read: (count) => `read ${plural(count, 'file')}`,
    search: (count) => `searched ${plural(count, 'time')}`,
    subagent: (count) => `ran ${plural(count, 'sub-agent')}`,
    tool: (count) => `used ${plural(count, 'tool')}`,
    web: (count) => `browsed ${plural(count, 'page')}`,
};

function plural(count: number, noun: string) {
    return `${count} ${noun}${count === 1 ? '' : 's'}`;
}
