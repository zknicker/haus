import type { ServerWorkState } from '../../hooks/agents/use-current-agent-activity.tsx';

export type AgentActivityGhostTempo = 'calm' | 'lively';

export function resolveAgentActivityGhostTempo(
    workState: ServerWorkState | null
): AgentActivityGhostTempo {
    return workState === 'working' ? 'lively' : 'calm';
}
