import type { AgentExecutionOutline, ExecutionToolKind } from '@haus/api';
import { formatTraceDuration } from '../../turn-trace/turn-trace-duration.ts';
import { sliceOutline, type WorkWindow } from './work-window.ts';

export type RunStepsPhase = 'completed' | 'failed' | 'interrupted' | 'running';

export type WorkCountKey = 'command' | 'edit' | 'read' | 'search' | 'subagent' | 'tool' | 'web';

export type WorkCounts = Readonly<Partial<Record<WorkCountKey, number>>>;

export interface RunFailure {
    readonly detail: string | null;
    readonly reason: string | null;
    readonly step: { readonly key: string; readonly label: string } | null;
}

export interface WorkSummary {
    readonly counts: WorkCounts;
    readonly durationLabel: string | null;
    readonly failure: RunFailure | null;
    readonly liveLabel: string | null;
    readonly pause?: string;
    readonly phase: RunStepsPhase;
    readonly thinkingMs: number;
    readonly workCount: number;
}

export interface WorkLine {
    readonly counts: string | null;
    readonly duration: string | null;
    readonly lead: string;
}

export function summarizeOutline(
    outline: AgentExecutionOutline,
    span: WorkWindow,
    phase: RunStepsPhase,
    cause: Omit<RunFailure, 'step'> = { detail: null, reason: null }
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
        return key ? addCount(current, key, step.fileCount) : current;
    }, {});
    const failed = top.filter((step) => step.status === 'failed').at(-1);
    const summary: WorkSummary = {
        counts,
        durationLabel: formatTraceDuration(durationMs),
        failure:
            phase === 'failed'
                ? {
                      detail: cause.detail,
                      reason: cause.reason,
                      step: failed?.label ? { key: failed.id, label: failed.label } : null,
                  }
                : null,
        liveLabel: null,
        phase,
        thinkingMs: top
            .filter((step) => step.kind === 'reasoning')
            .reduce((total, step) => total + (step.durationMs ?? 0), 0),
        workCount: top.length,
    };
    return summary;
}

export function describeWork(summary: WorkSummary) {
    const counts = readCountsLabel(summary.counts, summary.thinkingMs);
    if (summary.phase === 'running') {
        const line: WorkLine = {
            counts,
            duration: null,
            lead: summary.liveLabel ? `${summary.liveLabel}…` : 'Working',
        };
        return line;
    }
    const duration = summary.durationLabel;
    const [timed, untimed] = summary.pause
        ? [`${summary.pause} after`, summary.pause]
        : settledLeads[summary.phase];
    const line: WorkLine = { counts, duration, lead: duration ? timed : untimed };
    return line;
}

export function readWorkText(line: WorkLine) {
    const head = line.duration ? `${line.lead} ${line.duration}` : line.lead;
    return line.counts ? `${head} · ${line.counts}` : head;
}

export function isQuietWork(summary: WorkSummary) {
    return summary.workCount === 0 && summary.phase === 'completed';
}

export function readCountsLabel(counts: WorkCounts, thinkingMs = 0) {
    const thought = formatThinking(thinkingMs);
    const parts = countOrder.flatMap((key) => {
        const count = counts[key] ?? 0;
        return count > 0 ? [countPhrases[key](count)] : [];
    });
    const label = [...(thought ? [`thought for ${thought}`] : []), ...parts].join(', ');
    return label || null;
}

export function countKeyOf(kind: ExecutionToolKind) {
    const key: WorkCountKey | null = countKeys[kind];
    return key;
}

export function addCount(counts: WorkCounts, key: WorkCountKey, count = 1) {
    const next: WorkCounts = { ...counts, [key]: (counts[key] ?? 0) + count };
    return next;
}

function formatThinking(ms: number) {
    const seconds = Math.round(ms / 1000);
    if (seconds < 1) {
        return null;
    }
    return seconds < 60 ? `${seconds}s` : `${Math.round(seconds / 60)}m`;
}

const settledLeads: Readonly<Record<Exclude<RunStepsPhase, 'running'>, readonly [string, string]>> =
    {
        completed: ['Worked for', 'Worked'],
        failed: ['Failed after', 'Failed'],
        interrupted: ['Stopped after', 'Stopped'],
    };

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
