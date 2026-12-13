import type { TokenUsageOverview } from '@haus/api';
import { formatUsageDay, usageDatesThroughToday } from './token-usage-view.ts';

export interface AgentUsageDay {
    date: string;
    label: string;
    tokens: number;
}

export interface AgentUsageSummary {
    days: number;
    points: AgentUsageDay[];
    totalTokens: number;
}

export function summarizeAgentTokenUsage(
    usage: TokenUsageOverview,
    agentId: string,
    days = 30,
    now: Date = new Date()
) {
    const dates = usageDatesThroughToday(days, now);
    const start = dates[0] ?? '';
    const end = dates.at(-1) ?? '';
    const tokensByDate = new Map<string, number>();
    let totalTokens = 0;

    for (const item of usage.breakdown) {
        if (item.agentId !== agentId || item.date < start || item.date > end) {
            continue;
        }
        tokensByDate.set(item.date, (tokensByDate.get(item.date) ?? 0) + item.totalTokens);
        totalTokens += item.totalTokens;
    }

    return {
        days,
        points: dates.map((date) => ({
            date,
            label: formatUsageDay(date),
            tokens: tokensByDate.get(date) ?? 0,
        })),
        totalTokens,
    } satisfies AgentUsageSummary;
}

export function agentUsageSparkline(summary: AgentUsageSummary) {
    return summary.points.map((point) => ({ label: point.label, tokens: point.tokens }));
}
