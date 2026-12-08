import type { AgentExecutionJournal } from '@haus/api';
import type { ToolPartState } from '@heroui-pro/react/chat-tool';
import { formatTraceDuration } from '../../turn-trace/turn-trace-duration.ts';
import { readReasoning } from '../../turn-trace/turn-trace-reasoning.tsx';
import type { TurnTraceStatus, TurnTraceTool } from '../../turn-trace/turn-trace-tool-model.ts';
import { buildTurnTraceView, type TurnTraceStep } from '../../turn-trace/turn-trace-view.ts';
import {
    addCount,
    countKeyOf,
    type RunStepsPhase,
    type WorkCounts,
    type WorkSummary,
} from './work-summary.ts';

export type { RunFailure, RunStepsPhase } from './work-summary.ts';

export type RunStepStatus = 'done' | 'failed' | 'interrupted' | 'running';

interface RunStepBase {
    readonly durationLabel: string | null;
    readonly key: string;
    readonly label: string;
    readonly status: RunStepStatus;
}

export interface RunToolStep extends RunStepBase {
    readonly detail: string | null;
    readonly kind: 'tool';
    readonly tool: TurnTraceTool;
}

export interface RunGroupStep extends RunStepBase {
    readonly kind: 'group';
    readonly members: readonly RunStep[];
}

export interface RunReasoningStep extends RunStepBase {
    readonly body: string | null;
    readonly kind: 'reasoning';
}

export type RunStep = RunGroupStep | RunReasoningStep | RunToolStep;

export interface RunStepsView extends WorkSummary {
    readonly activeKey: string | null;
    readonly steps: readonly RunStep[];
}

export function buildRunStepsView(input: {
    journal: AgentExecutionJournal | null;
    now: number;
    phase: RunStepsPhase;
    reason?: string | null;
}) {
    const trace = buildTurnTraceView(input.journal, [], input.now);
    const steps = trace.steps.flatMap(toRunStep);
    const phase = input.phase;
    const failedStep = steps.filter(isFailed).at(-1);
    const active = phase === 'running' ? trace.steps.filter(isTraceRunning).at(-1) : undefined;
    const work = countTrace(trace.steps);
    return {
        activeKey: phase === 'running' ? (steps.filter(isRunning).at(-1)?.key ?? null) : null,
        counts: work.counts,
        durationLabel: formatTraceDuration(trace.totals.durationMs, {
            isRunning: phase === 'running',
        }),
        failedStep: phase === 'failed' ? null : (failedStep?.label ?? null),
        failure:
            phase === 'failed'
                ? {
                      reason: readFailureReason(trace.error?.message) ?? input.reason ?? null,
                      step: failedStep ? { key: failedStep.key, label: failedStep.label } : null,
                  }
                : null,
        liveLabel: active ? readLiveLabel(active) : null,
        phase,
        steps,
        workCount: work.count,
    } satisfies RunStepsView;
}

export function readFailureReason(message: string | null | undefined) {
    const sentence =
        message
            ?.trim()
            .split(/(?<=[.!?])\s/)[0]
            ?.replace(/[.!?]$/, '') ?? '';
    return sentence.length > 0 ? sentence : null;
}

export function toolPartState(status: RunStepStatus) {
    const state: ToolPartState =
        status === 'running'
            ? 'input-available'
            : status === 'failed'
              ? 'output-error'
              : 'output-available';
    return state;
}

const toRunStep: (step: TurnTraceStep) => RunStep[] = (step) => {
    const base = {
        durationLabel: formatTraceDuration(step.timing.durationMs, {
            isRunning: step.timing.isRunning,
        }),
        key: step.key,
    };
    switch (step.kind) {
        case 'call':
            return [
                {
                    ...base,
                    detail: step.tool.target?.dir || step.tool.detail,
                    kind: 'tool',
                    label: step.label,
                    status: toStepStatus(step.status),
                    tool: step.tool,
                },
            ];
        case 'fold':
        case 'haus':
            return [group(base, step.label, step.status, step.members.flatMap(toRunStep))];
        case 'subagent':
            return [group(base, step.label, step.status, step.children.flatMap(toRunStep))];
        case 'reasoning': {
            const { body, title } = readReasoning(step.reasoning.text);
            return [
                {
                    ...base,
                    body,
                    kind: 'reasoning',
                    label: title ?? 'Thought',
                    status: step.isStreaming ? 'running' : 'done',
                },
            ];
        }
        case 'thought':
            return [
                {
                    ...base,
                    body: step.thoughts.length > 1 ? step.thoughts.join('\n\n') : null,
                    kind: 'reasoning',
                    label: step.thoughts.at(-1) ?? 'Thought',
                    status: step.isStreaming ? 'running' : 'done',
                },
            ];
        default:
            return [];
    }
};

function countTrace(steps: readonly TurnTraceStep[]) {
    return steps.reduce(
        (work: { count: number; counts: WorkCounts }, step) => {
            switch (step.kind) {
                case 'call': {
                    const key = countKeyOf(step.tool.kind);
                    return {
                        count: work.count + 1,
                        counts: key ? addCount(work.counts, key) : work.counts,
                    };
                }
                case 'fold': {
                    const key = countKeyOf(step.toolKind);
                    const size = step.members.length;
                    return {
                        count: work.count + size,
                        counts: key ? addCount(work.counts, key, size) : work.counts,
                    };
                }
                case 'subagent':
                    return { count: work.count + 1, counts: addCount(work.counts, 'subagent') };
                case 'reasoning':
                case 'thought':
                    return { ...work, count: work.count + 1 };
                default:
                    return work;
            }
        },
        { count: 0, counts: {} }
    );
}

function readLiveLabel(step: TurnTraceStep) {
    switch (step.kind) {
        case 'call':
        case 'fold':
        case 'subagent':
            return step.label;
        case 'haus':
            return step.members.filter(isTraceRunning).at(-1)?.label ?? step.label;
        case 'reasoning':
        case 'thought':
            return 'Thinking';
        default:
            return null;
    }
}

function group(
    base: Pick<RunStepBase, 'durationLabel' | 'key'>,
    label: string,
    status: TurnTraceStatus,
    members: RunStep[]
) {
    return {
        ...base,
        kind: 'group',
        label,
        members,
        status: toStepStatus(status),
    } satisfies RunGroupStep;
}

function toStepStatus(status: TurnTraceStatus) {
    const stepStatus: RunStepStatus =
        status === 'running' || status === 'failed' || status === 'interrupted' ? status : 'done';
    return stepStatus;
}

function isFailed(step: RunStep) {
    return step.status === 'failed';
}

function isRunning(step: RunStep) {
    return step.status === 'running';
}

function isTraceRunning(step: TurnTraceStep) {
    return 'status' in step ? step.status === 'running' : step.kind !== 'event' && step.isStreaming;
}
