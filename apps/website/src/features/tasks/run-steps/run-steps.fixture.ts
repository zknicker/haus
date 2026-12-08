import type { AgentExecutionJournal, AgentExecutionJournalTool } from '@haus/api';

export function at(seconds: number) {
    return new Date(Date.UTC(2026, 2, 31, 15, 0, seconds)).toISOString();
}

export function tool(overrides: Partial<AgentExecutionJournalTool>) {
    return {
        endedAt: at(4),
        startedAt: at(3),
        status: 'completed',
        toolCallId: 'call-1',
        toolName: 'bash',
        ...overrides,
    } satisfies AgentExecutionJournalTool;
}

export function journal(overrides: Partial<AgentExecutionJournal>) {
    return {
        runId: 'run_1',
        startedAt: at(0),
        status: 'completed',
        tools: [],
        ...overrides,
    } satisfies AgentExecutionJournal;
}
