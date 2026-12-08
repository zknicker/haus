import { type AgentIdleCompactionReport, agentIdleCompactionReportSchema } from '@haus/api';
import type { HausDatabase } from '../postgres/connection.ts';
import { recordAgentTurnSummary } from './record-agent-turn.ts';

export async function ingestAgentIdleCompaction(
    db: HausDatabase,
    computerId: string,
    frame: unknown
): Promise<boolean> {
    const report = agentIdleCompactionReportSchema.safeParse(frame);
    if (!report.success) {
        return false;
    }
    await recordAgentIdleCompaction(db, computerId, report.data);
    return true;
}

export async function recordAgentIdleCompaction(
    db: HausDatabase,
    computerId: string,
    report: AgentIdleCompactionReport
): Promise<void> {
    await recordAgentTurnSummary(db, computerId, {
        activity: { operations: [] },
        agentId: report.agentId,
        endedAt: report.endedAt,
        messageCount: 0,
        modelId: report.modelId,
        outputProduced: false,
        runId: report.compactionId,
        runtimeId: report.runtimeId,
        startedAt: report.startedAt,
        status: 'completed',
        summary: idleCompactionSummary(report),
        tokenUsage: report.tokenUsage,
        type: 'turn',
        visibleMessages: [],
    });
}

export function idleCompactionSummary(
    report: Pick<AgentIdleCompactionReport, 'tokensAfter' | 'tokensBefore'>
): string {
    const { tokensAfter, tokensBefore } = report;
    if (tokensBefore === null || tokensAfter === null) {
        return 'Compacted idle context.';
    }
    return `Compacted idle context: ${compactTokens(tokensBefore)} → ${compactTokens(tokensAfter)} tokens.`;
}

function compactTokens(tokens: number): string {
    return tokens >= 1000 ? `${Math.round(tokens / 1000)}K` : String(tokens);
}
