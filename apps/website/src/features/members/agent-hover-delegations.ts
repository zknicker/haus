import type { AgentActiveDelegation } from '@haus/api';
import { formatElapsedSince, type HoverTimedLine } from './agent-hover-activity-model.ts';

export function formatAgentDelegationSummary(
    delegations: readonly AgentActiveDelegation[] | undefined,
    now: number
): HoverTimedLine | null {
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
    };
}
