import type {
    AgentExecutionJournal,
    AgentExecutionJournalReasoning,
    AgentExecutionJournalTool,
} from '@haus/api';

const day = '2026-10-06T17:';
export const host =
    '/Users/zknicker/.haus/dev/cnreview/computer/servers/srv_WaQNQzGWyLYyqZDE/agents/agt_5Pu8v37EEX9Jrmsa/workspace';

export function t(clock: string) {
    return `${day}${clock}Z`;
}

export function call(
    toolCallId: string,
    toolName: string,
    [start, end]: readonly [string, string?],
    input: unknown,
    extra: Partial<AgentExecutionJournalTool> = {}
) {
    return {
        input,
        startedAt: t(start),
        status: 'completed',
        toolCallId,
        toolName,
        ...(end ? { endedAt: t(end) } : {}),
        ...extra,
    } satisfies AgentExecutionJournalTool;
}

export function think(id: string, start: string, end: string, text: string) {
    return {
        endedAt: t(end),
        id,
        startedAt: t(start),
        text,
    } satisfies AgentExecutionJournalReasoning;
}

export function journal(
    runId: string,
    [start, end]: readonly [string, string?],
    tools: AgentExecutionJournalTool[],
    extra: Partial<AgentExecutionJournal> = {}
) {
    return {
        runId,
        startedAt: t(start),
        status: 'completed',
        tools,
        ...(end ? { endedAt: t(end) } : {}),
        ...extra,
    } satisfies AgentExecutionJournal;
}
