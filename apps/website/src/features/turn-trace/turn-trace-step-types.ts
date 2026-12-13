import type { AgentActivityEvent, AgentExecutionJournalReasoning } from '@haus/api';
import type { TurnTraceLane, TurnTraceTiming } from './turn-trace-timing.ts';
import type { TurnTraceStatus, TurnTraceTool, TurnTraceToolKind } from './turn-trace-tool-model.ts';

export interface TurnTraceStepBase {
    readonly key: string;
    readonly parallel: TurnTraceLane | null;
    readonly timing: TurnTraceTiming;
}

export interface TurnTraceCallStep extends TurnTraceStepBase {
    readonly kind: 'call';
    readonly label: string;
    readonly status: TurnTraceStatus;
    readonly tool: TurnTraceTool;
}

export interface TurnTraceSubagentStep extends TurnTraceStepBase {
    readonly children: readonly TurnTraceStep[];
    readonly kind: 'subagent';
    readonly label: string;
    readonly status: TurnTraceStatus;
    readonly tool: TurnTraceTool;
}

export interface TurnTraceFoldStep extends TurnTraceStepBase {
    readonly isParallel: boolean;
    readonly kind: 'fold';
    readonly label: string;
    readonly members: readonly TurnTraceCallStep[];
    readonly status: TurnTraceStatus;
    readonly toolKind: TurnTraceToolKind;
}

export interface TurnTraceHausStep extends TurnTraceStepBase {
    readonly kind: 'haus';
    readonly label: string;
    readonly members: readonly TurnTraceCallStep[];
    readonly status: TurnTraceStatus;
}

export interface TurnTraceReasoningStep extends TurnTraceStepBase {
    readonly isStreaming: boolean;
    readonly kind: 'reasoning';
    readonly reasoning: AgentExecutionJournalReasoning;
}

export interface TurnTraceThoughtStep extends TurnTraceStepBase {
    readonly isStreaming: boolean;
    readonly kind: 'thought';
    readonly thoughts: readonly string[];
}

export interface TurnTraceEventStep extends TurnTraceStepBase {
    readonly event: AgentActivityEvent;
    readonly kind: 'event';
}

export type TurnTraceStep =
    | TurnTraceCallStep
    | TurnTraceEventStep
    | TurnTraceFoldStep
    | TurnTraceHausStep
    | TurnTraceReasoningStep
    | TurnTraceSubagentStep
    | TurnTraceThoughtStep;
