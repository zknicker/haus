import type { AgentStartCommand, AgentTurnSummary } from '@haus/api';
import type { RunTurnResult } from './run-turn.ts';
import { StartingCheckoutError, turnFailureFields } from './turn-failure.ts';

export interface TurnFacts {
    readonly compacted?: true;
    readonly memoryCrossedWarning?: true;
    readonly summary?: string;
}

export function turnFacts(compacted: boolean, memoryCrossedWarning: boolean) {
    const facts: TurnFacts = {
        ...(compacted ? { compacted: true as const } : {}),
        ...(memoryCrossedWarning ? { memoryCrossedWarning: true as const } : {}),
    };
    return facts;
}

export function turnSummary(input: {
    activity: AgentTurnSummary['activity'];
    dispatched: boolean;
    endedAt: string;
    result: RunTurnResult;
    sendCount: number;
    start: Pick<AgentStartCommand, 'agentId' | 'modelId' | 'runId' | 'runtimeId'>;
    startedAt: string;
    visibleMessages: AgentTurnSummary['visibleMessages'];
}) {
    const { result, sendCount, start } = input;
    const began = !(result.failure instanceof StartingCheckoutError);
    const summary: AgentTurnSummary = {
        activity: input.activity,
        agentId: start.agentId,
        ...(result.compacted ? { compacted: true } : {}),
        endedAt: input.endedAt,
        ...(result.memoryCrossedWarning ? { memoryCrossedWarning: true } : {}),
        messageCount: sendCount,
        modelId: start.modelId,
        outputProduced: sendCount > 0 || (began && input.dispatched),
        runId: start.runId,
        runtimeId: start.runtimeId,
        startedAt: input.startedAt,
        status: result.status,
        summary: result.summary ?? summaryText(result.status, sendCount),
        tokenUsage: result.tokenUsage,
        type: 'turn',
        visibleMessages: input.visibleMessages,
        ...(result.status === 'failed' || result.failure ? turnFailureFields(result.failure) : {}),
    };
    return summary;
}

function summaryText(status: AgentTurnSummary['status'], sendCount: number) {
    if (status === 'completed') {
        return `Sent ${sendCount} message(s).`;
    }
    return status === 'interrupted'
        ? 'The Agent turn was interrupted.'
        : 'The Agent turn did not complete.';
}
