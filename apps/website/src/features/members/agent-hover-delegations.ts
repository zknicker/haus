import type { Agent, AgentActiveDelegation } from '@haus/api';
import { availabilityLabel } from '../computers/presentation.ts';
import { formatElapsedSince, type HoverTimedLine } from './agent-hover-activity-model.ts';

export function agentHoverMeta(
    agent: Pick<Agent, 'availability' | 'backgroundSubagents' | 'wakePause'>
) {
    const label = availabilityLabel(agent);
    const count = agent.backgroundSubagents;
    if (count === 0) {
        return label;
    }
    return `${label} · ${count === 1 ? '1 sub-agent' : `${count} sub-agents`} running`;
}

export function formatAgentDelegationSummary(
    delegations: readonly AgentActiveDelegation[] | undefined,
    now: number
) {
    if (!delegations || delegations.length === 0) {
        return null;
    }
    const earliest = Math.min(...delegations.map((delegation) => Date.parse(delegation.startedAt)));
    return {
        elapsed: formatElapsedSince(earliest, now),
        label:
            delegations.length === 1
                ? '1 sub-agent running'
                : `${delegations.length} sub-agents running`,
    } satisfies HoverTimedLine | null;
}
