import {
    type AgentExecutionJournalTool,
    isExecutionBookkeeping,
    unwrapShellCommand,
} from '@haus/api';
import type { ToolPartState } from '@heroui-pro/react/chat-tool';
import { readFailure, type TurnTraceError } from './turn-trace-error.ts';
import { type HausMessage, readHausMessage } from './turn-trace-haus-command.ts';
import { readTracePath, type TracePath } from './turn-trace-path.ts';
import { readShellLabel, type ShellLabel } from './turn-trace-shell-label.ts';
import {
    formatSubagentInterruption,
    formatSubagentLabel,
    resolveSubagentStatus,
} from './turn-trace-subagent.ts';
import type { TraceLabel } from './turn-trace-tense.ts';
import {
    blankToolFields,
    readToolFields,
    type TurnTraceToolFields,
} from './turn-trace-tool-fields.ts';
import {
    readHausImageStep,
    readToolImage,
    readToolLabels,
    type TurnTraceImage,
} from './turn-trace-tool-image.ts';
import { readRecord, readTraceText, stableJson } from './turn-trace-values.ts';

export type { TurnTraceToolFields, TurnTraceToolKind } from './turn-trace-tool-fields.ts';
export type { TurnTraceImage } from './turn-trace-tool-image.ts';

export type TurnTraceStatus = 'completed' | 'failed' | 'interrupted' | 'running' | 'warning';

export interface TurnTraceTool extends TurnTraceToolFields {
    readonly children: readonly TurnTraceTool[];
    readonly detail: string | null;
    readonly error: unknown;
    readonly extraCommands: number;
    readonly failedChildCount: number;
    readonly failure: TurnTraceError | null;
    readonly hausMessage: HausMessage | null;
    readonly image: TurnTraceImage | null;
    readonly interrupted: boolean;
    readonly interruption: string | null;
    readonly isBookkeeping: boolean;
    readonly label: string;
    readonly labels: TraceLabel;
    readonly output: unknown;
    readonly preliminary: unknown;
    readonly report: string | null;
    readonly scriptLines: number;
    readonly source: AgentExecutionJournalTool;
    readonly state: ToolPartState;
    readonly status: TurnTraceStatus;
    readonly target: TracePath | null;
}

const interruptionReasons: Record<string, string> = {
    computer_restart: 'the device restarted',
    stream_abort: 'the run was stopped',
    stream_error: 'the execution stream failed',
};

export function classifyTraceTool(
    tool: AgentExecutionJournalTool,
    children: readonly TurnTraceTool[] = []
) {
    const name = tool.toolName.trim();
    const isSubagent = tool.subagent !== undefined || children.length > 0;
    const runStatus = resolveSubagentStatus(tool);
    const baseFields: TurnTraceToolFields = isSubagent
        ? { ...blankToolFields, kind: 'subagent' }
        : readToolFields(name, readRecord(tool.input) ?? {});
    const output = resolveTraceOutput(tool);
    const hausImage = readHausImageStep(baseFields, output);
    const fields: TurnTraceToolFields = hausImage ? { ...baseFields, kind: 'image' } : baseFields;
    const shell =
        fields.kind === 'shell' && fields.command
            ? readShellLabel(fields.command, fields.description)
            : null;
    const labels = isSubagent ? readSubagentLabels(tool) : readToolLabels(fields, name, hausImage);
    const failedChildCount = countFailedChildren(tool, children);
    const error = resolveTraceError(tool);
    const target = fields.path ? readTracePath(fields.path) : null;
    const isBookkeeping =
        !(isSubagent || hausImage) && isExecutionBookkeeping({ input: tool.input, toolName: name });

    return {
        ...fields,
        children,
        ...readShellFacts(shell),
        ...(hausImage?.cost ? { detail: hausImage.cost } : {}),
        error,
        failedChildCount,
        failure: runStatus === 'failed' ? readFailure(tool.failure, error) : null,
        hausMessage: readBookkeepingMessage(isBookkeeping, fields.command),
        image: readToolImage({ fields, hausImage, input: tool.input, name, output }),
        interrupted: runStatus === 'interrupted',
        interruption: readInterruption(tool, isSubagent),
        isBookkeeping,
        label: runStatus === 'running' ? labels.present : labels.past,
        labels,
        output,
        preliminary: resolveTracePreliminary(tool),
        report: isSubagent && runStatus === 'completed' ? readTraceText(output) : null,
        source: tool,
        state: resolveToolPartState(tool),
        status: runStatus === 'completed' && failedChildCount > 0 ? 'warning' : runStatus,
        target,
    } satisfies TurnTraceTool;
}

function countFailedChildren(tool: AgentExecutionJournalTool, children: readonly TurnTraceTool[]) {
    return (
        tool.subagent?.failedToolCount ??
        children.reduce(
            (count, child) => count + child.failedChildCount + (child.status === 'failed' ? 1 : 0),
            0
        )
    );
}

function readInterruption(tool: AgentExecutionJournalTool, isSubagent: boolean) {
    return (
        formatInterruption(tool) ??
        (isSubagent ? formatSubagentInterruption(tool) : null) ??
        (resolveSubagentStatus(tool) === 'interrupted'
            ? 'The call stopped before it finished.'
            : null)
    );
}

export function resolveToolPartState(tool: AgentExecutionJournalTool) {
    const status = resolveSubagentStatus(tool);
    if (status === 'running') {
        return 'input-available' satisfies ToolPartState;
    }
    return (status === 'failed' ? 'output-error' : 'output-available') satisfies ToolPartState;
}

export function resolveTraceOutput(tool: AgentExecutionJournalTool) {
    return tool.output ?? tool.final?.output ?? undefined;
}

export function resolveTraceError(tool: AgentExecutionJournalTool) {
    return tool.error ?? tool.final?.error ?? undefined;
}

export function resolveTracePreliminary(tool: AgentExecutionJournalTool) {
    const preliminary = tool.preliminary?.output;
    if (preliminary === undefined) {
        return undefined;
    }
    return stableJson(preliminary) === stableJson(resolveTraceOutput(tool))
        ? undefined
        : preliminary;
}

export function formatInterruption(tool: AgentExecutionJournalTool) {
    const interruption = tool.interruptions?.at(-1);
    if (!interruption) {
        return null;
    }
    return `Interrupted because ${interruptionReasons[interruption.reason] ?? 'the run ended'}.`;
}

function readSubagentLabels(tool: AgentExecutionJournalTool) {
    const label = formatSubagentLabel(tool);
    return { past: label, present: label } satisfies TraceLabel;
}

function readShellFacts(shell: ShellLabel | null) {
    return {
        detail: shell?.detail ?? null,
        extraCommands: shell?.extraCommands ?? 0,
        scriptLines: shell?.lines ?? 0,
    };
}

function readBookkeepingMessage(isBookkeeping: boolean, command: string | null) {
    return isBookkeeping && command ? readHausMessage(unwrapShellCommand(command)) : null;
}
