import type { AgentExecutionJournal, AgentExecutionOutline } from '@haus/api';
import type { ToolPartState } from '@heroui-pro/react/chat-tool';
import { formatTraceDuration } from '../../turn-trace/turn-trace-duration.ts';
import { readReasoning } from '../../turn-trace/turn-trace-reasoning.tsx';
import type { TurnTraceStatus, TurnTraceTool } from '../../turn-trace/turn-trace-tool-model.ts';
import { buildTurnTraceView, type TurnTraceStep } from '../../turn-trace/turn-trace-view.ts';

export type RunStepsPhase = 'completed' | 'failed' | 'interrupted' | 'running';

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

export interface RunStepsHeader {
    readonly durationLabel: string | null;
    readonly failure: RunFailure | null;
    readonly phase: RunStepsPhase;
    readonly stepCount: number;
    readonly summary: string;
}

export interface RunFailure {
    readonly reason: string | null;
    readonly step: { readonly key: string; readonly label: string } | null;
}

export interface RunStepsView extends RunStepsHeader {
    readonly activeKey: string | null;
    readonly steps: readonly RunStep[];
}

export function buildOutlineHeader(
    outline: AgentExecutionOutline,
    phase: RunStepsPhase,
    reason: string | null = null
) {
    const steps = outline.steps.filter((step) => step.kind !== 'subagent');
    const failedStep =
        outline.steps.filter((step) => step.status === 'failed' && step.depth === 0).at(-1) ??
        steps.filter((step) => step.status === 'failed').at(-1);
    const failure =
        phase === 'failed'
            ? {
                  reason,
                  step: failedStep?.label ? { key: failedStep.id, label: failedStep.label } : null,
              }
            : null;
    const stepCount = steps.length + (outline.omittedSteps ?? 0);
    return {
        durationLabel: formatTraceDuration(outline.durationMs),
        failure,
        phase,
        stepCount,
        summary: readSummary(phase, stepCount, failure),
    } satisfies RunStepsHeader;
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
    const durationLabel = formatTraceDuration(trace.totals.durationMs, {
        isRunning: phase === 'running',
    });
    const stepCount = countLeaves(steps);
    const failedStep = steps.filter(isFailed).at(-1);
    const failure =
        phase === 'failed'
            ? {
                  reason: readFailureReason(trace.error?.message) ?? input.reason ?? null,
                  step: failedStep ? { key: failedStep.key, label: failedStep.label } : null,
              }
            : null;
    return {
        activeKey: phase === 'running' ? (steps.filter(isRunning).at(-1)?.key ?? null) : null,
        durationLabel,
        failure,
        phase,
        stepCount,
        steps,
        summary: readSummary(phase, stepCount, failure),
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

function readSummary(phase: RunStepsPhase, count: number, failure: RunFailure | null) {
    const steps = count === 0 ? null : `${count} ${count === 1 ? 'step' : 'steps'}`;
    switch (phase) {
        case 'running':
            return joinSummary('Working', steps);
        case 'failed': {
            const lead = failure?.step
                ? `Failed at ${failure.step.label}`
                : joinSummary('Failed', failure?.reason ?? null);
            return joinSummary(lead, steps);
        }
        case 'interrupted':
            return steps ? `Stopped after ${steps}` : 'Stopped';
        default:
            return steps ?? 'No steps';
    }
}

function joinSummary(lead: string, rest: string | null) {
    return rest ? `${lead} · ${rest}` : lead;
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

const countLeaves: (steps: readonly RunStep[]) => number = (steps) =>
    steps.reduce(
        (count, step) => count + (step.kind === 'group' ? countLeaves(step.members) : 1),
        0
    );

function isFailed(step: RunStep) {
    return step.status === 'failed';
}

function isRunning(step: RunStep) {
    return step.status === 'running';
}
