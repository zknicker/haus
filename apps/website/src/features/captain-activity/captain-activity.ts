import type { Agent, AgentLifecycleEvent } from '@haus/api';
import {
    type CurrentAgentActivity,
    filterCurrentAgentActivityByLifecycle,
    formatCurrentAgentActivityLabel,
} from '../../hooks/agents/current-agent-activity.ts';

export interface HappeningNowAgent {
    agent: Agent | null;
    id: string;
    label: string;
    name: string;
    step: string;
}

export function currentAgentActivityLabels(
    activities: readonly CurrentAgentActivity[],
    lifecycles: ReadonlyMap<string, AgentLifecycleEvent>
): ReadonlyMap<string, string> {
    return new Map(
        filterCurrentAgentActivityByLifecycle(activities, lifecycles).map((activity) => [
            activity.agentId,
            formatCurrentAgentActivityLabel(activity),
        ])
    );
}

export function happeningNowAgentRows(
    activities: readonly CurrentAgentActivity[],
    lifecycles: ReadonlyMap<string, AgentLifecycleEvent>,
    agents: readonly Agent[],
    now: number
): HappeningNowAgent[] {
    const agentById = new Map(agents.map((agent) => [agent.id, agent]));

    return filterCurrentAgentActivityByLifecycle(activities, lifecycles).map((activity) => {
        const agent = agentById.get(activity.agentId) ?? null;
        const step = formatCurrentAgentActivityLabel(activity);
        return {
            agent,
            id: activity.agentId,
            label: stepWithElapsed(step, activity.runStartedAt, now),
            name: agent?.displayName ?? `Captain ${activity.agentId.slice(-6)}`,
            step: withoutEllipsis(step),
        };
    });
}

function stepWithElapsed(label: string, runStartedAt: string | null, now: number): string {
    if (runStartedAt === null) {
        return label;
    }
    const seconds = Math.max(0, Math.floor((now - Date.parse(runStartedAt)) / 1000));
    const minutes = Math.floor(seconds / 60);
    const elapsed = minutes > 0 ? `${minutes}m ${seconds % 60}s` : `${seconds}s`;
    return `${withoutEllipsis(label)} · ${elapsed} elapsed`;
}

function withoutEllipsis(label: string): string {
    return label.replace(/…$/u, '');
}
