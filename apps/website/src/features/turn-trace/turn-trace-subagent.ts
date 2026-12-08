import type { AgentExecutionJournalTool } from '@haus/api';
import { formatTraceDuration } from './turn-trace-duration.ts';
import type { TurnTraceTiming } from './turn-trace-timing.ts';
import { readRecord, readString } from './turn-trace-values.ts';

type SubagentStatus = AgentExecutionJournalTool['status'];

const defaultSubagentType = 'general-purpose';

const labelPrefixes: Record<SubagentStatus, string> = {
    completed: 'Ran sub-agent',
    failed: 'Sub-agent failed',
    interrupted: 'Sub-agent interrupted',
    running: 'Running sub-agent',
};

const compactCount = new Intl.NumberFormat('en', {
    maximumFractionDigits: 1,
    notation: 'compact',
});

export function resolveSubagentStatus(tool: AgentExecutionJournalTool): SubagentStatus {
    return isBackgroundedRunning(tool) ? tool.status : (tool.subagent?.status ?? tool.status);
}

export function formatSubagentLabel(tool: AgentExecutionJournalTool): string {
    const input = readRecord(tool.input);
    const task =
        tool.subagent?.label ?? readString(input?.description) ?? readString(input?.subagent_type);
    const prefix = isBackgroundedRunning(tool)
        ? 'Started background sub-agent'
        : labelPrefixes[resolveSubagentStatus(tool)];
    return task ? `${prefix}: ${task}` : prefix;
}

function isBackgroundedRunning(tool: AgentExecutionJournalTool): boolean {
    return tool.subagent?.backgrounded === true && tool.subagent.status === 'running';
}

export function formatSubagentToolCount(
    tool: AgentExecutionJournalTool,
    childCount: number
): string | null {
    const toolUses = tool.subagent?.usage?.toolUses ?? childCount;
    return toolUses > 0 ? `${toolUses} ${toolUses === 1 ? 'tool' : 'tools'}` : null;
}

export function formatSubagentDetails(
    tool: AgentExecutionJournalTool,
    timing: TurnTraceTiming
): string {
    const type = tool.subagent?.subagentType;
    const tokens = tool.subagent?.usage?.totalTokens ?? 0;
    return [
        type && type !== defaultSubagentType ? type : null,
        tokens > 0 ? `${compactCount.format(tokens)} tokens` : null,
        formatTraceDuration(timing.durationMs, { isRunning: timing.isRunning }),
    ]
        .filter(Boolean)
        .join(' · ');
}

export function formatSubagentInterruption(tool: AgentExecutionJournalTool): string | null {
    return resolveSubagentStatus(tool) === 'interrupted'
        ? 'The sub-agent stopped before it finished.'
        : null;
}
