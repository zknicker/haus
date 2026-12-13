import type { ServerWorkState } from '../../hooks/agents/use-current-agent-activity.tsx';

export type AgentActivityGhostTempo = 'calm' | 'lively';

export function resolveAgentActivityGhostTempo(workState: ServerWorkState | null) {
    return (workState === 'working' ? 'lively' : 'calm') satisfies AgentActivityGhostTempo;
}
