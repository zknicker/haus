import type { Agent } from '@haus/api';
import type { AgentUsageSummary } from '../stats/agent-usage-summary.ts';
import { formatTokens } from '../stats/usage-format.ts';

export interface ActiveAgent {
    activityLabel: null | string;
    agent: Agent;
    days: number[];
    spike: AgentSpike | null;
    totalTokens: number;
}

export interface AgentSpike {
    multiple: null | number;
    todayTokens: number;
}

export const activeAgentWindowDays = 7;

export const activeAgentHistoryDays = activeAgentWindowDays + 1;

export const spikeMultiple = 3;

export const spikeFloorTokens = 5_000_000;

export const stripAgentLimit = 5;

export function toActiveAgent(
    agent: Agent,
    usage: AgentUsageSummary,
    activityLabel: null | string
) {
    const series = usage.points.map((point) => point.tokens);
    const days = series.slice(-activeAgentWindowDays);
    return {
        activityLabel,
        agent,
        days,
        spike: agentSpike(series),
        totalTokens: days.reduce((total, tokens) => total + tokens, 0),
    } satisfies ActiveAgent;
}

export function agentSpike(series: readonly number[]) {
    const todayTokens = series.at(-1) ?? 0;
    if (todayTokens < spikeFloorTokens) {
        return null;
    }
    const prior = series.slice(-activeAgentHistoryDays, -1);
    const firstUsed = prior.findIndex((tokens) => tokens > 0);
    if (firstUsed === -1) {
        return { multiple: null, todayTokens } satisfies AgentSpike | null;
    }
    const usual = median(prior.slice(firstUsed));
    if (usual > 0 && todayTokens < usual * spikeMultiple) {
        return null;
    }
    return {
        multiple: usual > 0 ? todayTokens / usual : null,
        todayTokens,
    } satisfies AgentSpike | null;
}

export function agentSpikeLabel(spike: AgentSpike) {
    if (spike.multiple === null) {
        return 'Unusual';
    }
    const multiple =
        spike.multiple >= 10 ? Math.round(spike.multiple).toString() : spike.multiple.toFixed(1);
    return `${multiple}× usual`;
}

export function agentWeekLabel(entry: Pick<ActiveAgent, 'agent' | 'spike' | 'totalTokens'>) {
    const week = `${entry.agent.displayName}, ${formatTokens(entry.totalTokens)} tokens this week`;
    return entry.spike === null ? week : `${week}, ${agentSpikeLabel(entry.spike)}`;
}

export function rankActiveAgents(entries: readonly ActiveAgent[]) {
    return entries
        .filter((entry) => entry.totalTokens > 0 || entry.activityLabel !== null)
        .sort(
            (a, b) =>
                flag(b.spike) - flag(a.spike) ||
                flag(b.activityLabel) - flag(a.activityLabel) ||
                b.totalTokens - a.totalTokens ||
                a.agent.displayName.localeCompare(b.agent.displayName)
        );
}

export function busiestWeek(entries: readonly ActiveAgent[]) {
    return Math.max(0, ...entries.map((entry) => entry.totalTokens));
}

export function weekShare(entry: Pick<ActiveAgent, 'totalTokens'>, busiest: number) {
    return busiest > 0 ? (entry.totalTokens / busiest) * 100 : 0;
}

function flag(value: unknown) {
    return value === null ? 0 : 1;
}

function median(values: readonly number[]) {
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    if (sorted.length === 0) {
        return 0;
    }
    return sorted.length % 2 === 0
        ? ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2
        : (sorted[middle] ?? 0);
}
