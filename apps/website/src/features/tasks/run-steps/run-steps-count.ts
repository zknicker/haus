import type { TurnTraceStep } from '../../turn-trace/turn-trace-view.ts';
import { addCount, countKeyOf, type WorkCounts } from './work-summary.ts';

export interface TraceWork {
    readonly count: number;
    readonly counts: WorkCounts;
    readonly thinkingMs: number;
}

export function countTrace(steps: readonly TurnTraceStep[]) {
    return steps.reduce<TraceWork>(countStep, { count: 0, counts: {}, thinkingMs: 0 });
}

export function readLiveLabel(step: TurnTraceStep) {
    switch (step.kind) {
        case 'call':
        case 'subagent':
            return step.label;
        case 'fold':
        case 'haus':
            return step.members.filter(isTraceRunning).at(-1)?.label ?? step.label;
        case 'reasoning':
        case 'thought':
            return 'Thinking';
        default:
            return null;
    }
}

export function isTraceRunning(step: TurnTraceStep) {
    return 'status' in step ? step.status === 'running' : step.kind !== 'event' && step.isStreaming;
}

function countStep(work: TraceWork, step: TurnTraceStep) {
    switch (step.kind) {
        case 'call': {
            const key = isTraceRunning(step) ? null : countKeyOf(step.tool.kind);
            return {
                ...work,
                count: work.count + 1,
                counts: withCount(work.counts, key, sizeOf(step)),
            };
        }
        case 'fold': {
            const key = countKeyOf(step.toolKind);
            const finished = step.members
                .filter((member) => !isTraceRunning(member))
                .reduce((total, member) => total + sizeOf(member), 0);
            return {
                ...work,
                count: work.count + step.members.length,
                counts: withCount(work.counts, key, finished),
            };
        }
        case 'subagent': {
            const key = isTraceRunning(step) ? null : 'subagent';
            return { ...work, count: work.count + 1, counts: withCount(work.counts, key, 1) };
        }
        case 'reasoning':
        case 'thought':
            return {
                ...work,
                count: work.count + 1,
                thinkingMs:
                    work.thinkingMs + (step.isStreaming ? 0 : (step.timing.durationMs ?? 0)),
            };
        default:
            return work;
    }
}

function sizeOf(step: Extract<TurnTraceStep, { kind: 'call' }>) {
    return Math.max(1, step.tool.patchFiles.length);
}

function withCount(counts: WorkCounts, key: ReturnType<typeof countKeyOf>, size: number) {
    return key && size > 0 ? addCount(counts, key, size) : counts;
}
