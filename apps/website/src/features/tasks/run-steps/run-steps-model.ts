import type { AgentExecutionJournal } from '@haus/api';
import type { ToolPartState } from '@heroui-pro/react/chat-tool';
import { formatTraceDuration } from '../../turn-trace/turn-trace-duration.ts';
import { readTraceJson } from '../../turn-trace/turn-trace-json-model.ts';
import { readReasoning } from '../../turn-trace/turn-trace-reasoning.tsx';
import type {
    TurnTraceStatus,
    TurnTraceTool,
    TurnTraceToolKind,
} from '../../turn-trace/turn-trace-tool-model.ts';
import { readRecord, readString } from '../../turn-trace/turn-trace-values.ts';
import { buildTurnTraceView, type TurnTraceStep } from '../../turn-trace/turn-trace-view.ts';
import { countTrace, isTraceRunning, readLiveLabel } from './run-steps-count.ts';
import type { RunStepsPhase, WorkSummary } from './work-summary.ts';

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
    readonly toolKind: 'haus' | TurnTraceToolKind;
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
    const cause = readFailureCause(trace.error?.message);
    return {
        activeKey: phase === 'running' ? (steps.filter(isRunning).at(-1)?.key ?? null) : null,
        counts: work.counts,
        durationLabel: formatTraceDuration(trace.totals.durationMs, {
            isRunning: phase === 'running',
        }),
        failure:
            phase === 'failed'
                ? {
                      detail: cause?.detail ?? null,
                      reason: cause?.reason ?? input.reason ?? null,
                      step: failedStep ? { key: failedStep.key, label: failedStep.label } : null,
                  }
                : null,
        liveLabel: active ? readLiveLabel(active) : null,
        phase,
        steps,
        thinkingMs: work.thinkingMs,
        workCount: work.count,
    } satisfies RunStepsView;
}

export function readFailureCause(message: string | null | undefined) {
    const text = readString(message);
    if (!text) {
        return null;
    }
    const [sentence = text] = (readPayloadMessage(text) ?? text).split(/(?<=[.!?])\s/);
    const reason = withoutStop(sentence);
    return { detail: withoutStop(text) === reason ? null : text, reason };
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
            return [
                group(
                    base,
                    { ...step, label: readLiveLabel(step) ?? step.label },
                    step.toolKind,
                    step.members.flatMap(toRunStep)
                ),
            ];
        case 'haus':
            return [
                group(
                    base,
                    { ...step, label: readLiveLabel(step) ?? step.label },
                    'haus',
                    step.members.flatMap(toRunStep)
                ),
            ];
        case 'subagent':
            return [group(base, step, 'subagent', step.children.flatMap(toRunStep))];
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
    step: { readonly label: string; readonly status: TurnTraceStatus },
    toolKind: RunGroupStep['toolKind'],
    members: RunStep[]
) {
    return {
        ...base,
        kind: 'group',
        label: step.label,
        members,
        status: toStepStatus(step.status),
        toolKind,
    } satisfies RunGroupStep;
}

function toStepStatus(status: TurnTraceStatus) {
    const stepStatus: RunStepStatus =
        status === 'running' || status === 'failed' || status === 'interrupted' ? status : 'done';
    return stepStatus;
}

function readPayloadMessage(text: string) {
    const payload = readTraceJson(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    const record = readRecord(payload);
    return readString(readRecord(record?.error)?.message) ?? readString(record?.message);
}

function withoutStop(sentence: string) {
    return sentence.replace(/[.!?]$/, '');
}

function isFailed(step: RunStep) {
    return step.status === 'failed';
}

function isRunning(step: RunStep) {
    return step.status === 'running';
}
